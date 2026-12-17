// Finishing games and choosing who is on a court.

import { emptyCourt, isPlaying, playersOnCourts, startGame } from '../../game/courts';
import { autoFillCourts } from '../../game/fillCourts';
import { fixedPartners, waitingForPartner, type Partners } from '../../game/fixedPairs';
import { removeFromLines, reunitePairs } from '../../game/lines';
import { findPlayer, levelSitOuts, playerName } from '../../game/players';
import { applyResult, gameRecord } from '../../game/results';
import { recordPairings } from '../../game/roundRobin';
import { isScore } from '../../game/scores';
import { planWinnersStayGame, STREAK_LIMIT } from '../../game/winnersStay';
import type { ActiveCourt, AppState, Court, Matchup, Player, PlayerId, Team } from '../../types';
import { replaceAt, without } from '../../util';
import type { ActionOf } from '../actions';
import { undoStackWith, withToast } from '../helpers';

/** Records the result of the game on a court and moves its players on. */
export function recordWin(state: AppState, action: ActionOf<'RECORD_WIN'>): AppState {
  const { courtIdx, team } = action;
  const court = state.courts[courtIdx];
  if (!court || !isPlaying(court)) return state;

  const [winners, losers] =
    team === 'A' ? [court.teamA, court.teamB] : [court.teamB, court.teamA];
  const [winnerScore, loserScore] =
    team === 'A' ? [action.scoreA, action.scoreB] : [action.scoreB, action.scoreA];
  // The score is optional. Keep it only if it's a valid pair of scores that
  // agrees with who won; otherwise record the win without one.
  const score =
    isScore(winnerScore) && isScore(loserScore) && winnerScore > loserScore
      ? { winner: winnerScore, loser: loserScore }
      : null;

  const players = applyResult(state.players, winners, losers);
  const history = [gameRecord(court, players, winners, losers, score), ...state.history];
  const gameNumber = history.length;
  const lastGameOf = { ...state.lastGameOf };
  for (const id of [...winners, ...losers]) lastGameOf[id] = gameNumber;

  const recorded: AppState = {
    ...state,
    undoStack: undoStackWith(state, `Court ${court.id} win`),
    players,
    history,
    pairings: recordPairings(state.pairings, court.teamA, court.teamB),
    lastGameOf,
  };
  const movedOn = movePlayersOn(recorded, courtIdx, court, winners, losers);
  return autoFillCourts(reunitePairs(movedOn, [...losers, ...winners]));
}

/** Where the four players go once their game is over, under the session's queue type. */
function movePlayersOn(
  state: AppState,
  courtIdx: number,
  court: ActiveCourt,
  winners: Team,
  losers: Team
): AppState {
  const withCourt = (next: Court) => replaceAt(state.courts, courtIdx, next);

  switch (state.queueType) {
    case 'roundRobin':
      // All four come off and rejoin the back of the line, losers ahead of winners.
      return {
        ...state,
        waiting: [...state.waiting, ...losers, ...winners],
        courts: withCourt(emptyCourt(court.id)),
      };

    case 'brackets':
      return {
        ...state,
        winnersQueue: [...state.winnersQueue, ...winners],
        losersQueue: [...state.losersQueue, ...losers],
        courts: withCourt(emptyCourt(court.id)),
      };

    case 'lineUp':
      // All four go back to the waitlist, to line up again with whoever they like.
      return {
        ...state,
        waiting: [...state.waiting, ...losers, ...winners],
        courts: withCourt(emptyCourt(court.id)),
      };

    case 'winnersStay':
      return winnersStayOn(state, courtIdx, court, winners, losers);
  }
}

/**
 * Winners stay: the losers go to the back of the line, and the winners stay on
 * and split unless they have reached the streak limit. A fixed pair stays or
 * leaves as one, and never splits. A winner whose fixed partner wasn't on their
 * team (they were paired mid-game) comes off to join that partner.
 */
function winnersStayOn(
  state: AppState,
  courtIdx: number,
  court: ActiveCourt,
  winners: Team,
  losers: Team
): AppState {
  const partners = fixedPartners(state.players);
  const winnersAreFixedPair = partners.get(winners[0]) === winners[1];
  const reachedLimit = (id: PlayerId) =>
    (findPlayer(state.players, id)?.consecutiveWins ?? 0) >= STREAK_LIMIT;

  const partnerIsElsewhere = (id: PlayerId) => partners.has(id) && !winnersAreFixedPair;

  let leaving: PlayerId[];
  if (winnersAreFixedPair) leaving = winners.some(reachedLimit) ? [...winners] : [];
  else leaving = winners.filter((id) => reachedLimit(id) || partnerIsElsewhere(id));
  const staying = without(winners, leaving);
  const waiting = [...state.waiting, ...losers, ...leaving];
  // Coming off the court ends the streak.
  const players = state.players.map((p) =>
    leaving.includes(p.id) ? { ...p, consecutiveWins: 0 } : p
  );

  // Anyone whose fixed partner is still playing on another court can't go on yet.
  const otherCourts = state.courts.filter((_, i) => i !== courtIdx);
  const held = waitingForPartner(partners, otherCourts);
  const nextGame = planWinnersStayGame({
    staying,
    winnersAreFixedPair,
    waiting: waiting.filter((id) => !held.has(id)),
    partners,
    players,
  });
  if (!nextGame) {
    // No game can be formed around the winners yet, so they wait in line too.
    return {
      ...state,
      players,
      waiting: [...waiting, ...staying],
      courts: replaceAt(state.courts, courtIdx, emptyCourt(court.id)),
    };
  }

  const newcomers = without([...nextGame.teamA, ...nextGame.teamB], staying);
  return {
    ...state,
    players,
    waiting: without(waiting, newcomers),
    courts: replaceAt(state.courts, courtIdx, startGame(court, nextGame, 'continued')),
  };
}

/** Swaps players on a court mid-game. Anyone taken off goes to the front of the line. */
export function editCourtPlayers(
  state: AppState,
  { courtIdx, teamA, teamB }: ActionOf<'EDIT_COURT_PLAYERS'>
): AppState {
  const court = state.courts[courtIdx];
  if (!court || !isPlaying(court)) return state;

  const before = [...court.teamA, ...court.teamB];
  const after = [...teamA, ...teamB];

  // The choice may be out of date by the time it is saved: someone picked from
  // the line can have gone on another court, or been removed, in the meantime.
  const onOtherCourts = playersOnCourts(state.courts.filter((_, i) => i !== courtIdx));
  const allFree =
    new Set(after).size === 4 &&
    after.every((id) => findPlayer(state.players, id) && !onOtherCourts.includes(id));
  if (!allFree) return withToast(state, "Pick four different players who aren't on another court");

  // The edit can't separate a fixed pair, or put one of a pair on the court
  // without the other on their team. Two who were paired mid-game while apart
  // can stay as they are until this game ends.
  const partners = fixedPartners(state.players);
  const separated = after.find(
    (id) =>
      apartFromPartner(partners, id, { teamA, teamB }) &&
      !(before.includes(id) && apartFromPartner(partners, id, court))
  );
  if (separated != null) return withToast(state, keepTogetherMessage(state, partners, separated));
  const takenOff = without(before, after);
  const putOn = without(after, before);

  const next = removeFromLines(state, putOn);
  const edited = reunitePairs(
    {
      ...next,
      players: backFromRest(next.players, putOn),
      undoStack: undoStackWith(state, `Edit Court ${court.id} players`),
      waiting: [...takenOff, ...next.waiting],
      courts: replaceAt(state.courts, courtIdx, { ...court, teamA, teamB }),
    },
    takenOff
  );
  // Swapping people changes who is ready in line, so an empty court may now be fillable.
  return autoFillCourts(edited);
}

/**
 * Starts a game on an empty court with four players picked by hand, whatever
 * the queue says: a way out when a court is waiting and you'd rather play.
 */
export function fillCourtByHand(
  state: AppState,
  { courtIdx, teamA, teamB }: ActionOf<'FILL_COURT'>
): AppState {
  const court = state.courts[courtIdx];
  if (!court || isPlaying(court)) return state;

  const four = [...teamA, ...teamB];
  const onCourts = playersOnCourts(state.courts);
  const allFree =
    new Set(four).size === 4 &&
    four.every((id) => findPlayer(state.players, id) && !onCourts.includes(id));
  if (!allFree) return withToast(state, "Pick four different players who aren't on a court");

  const partners = fixedPartners(state.players);
  const separated = four.find((id) => apartFromPartner(partners, id, { teamA, teamB }));
  if (separated != null) return withToast(state, keepTogetherMessage(state, partners, separated));

  const next = removeFromLines(state, four);
  return autoFillCourts({
    ...next,
    undoStack: undoStackWith(state, `pick Court ${court.id} players`),
    players: backFromRest(next.players, four),
    courts: replaceAt(state.courts, courtIdx, startGame(court, { teamA, teamB }, 'manual')),
  });
}

/** True when the player has a fixed partner who isn't on their team in this matchup. */
function apartFromPartner(partners: Partners, id: PlayerId, teams: Matchup): boolean {
  const partnerId = partners.get(id);
  const team = teams.teamA.includes(id) ? teams.teamA : teams.teamB;
  return partnerId != null && !team.includes(partnerId);
}

function keepTogetherMessage(state: AppState, partners: Partners, id: PlayerId): string {
  const names = `${playerName(state.players, id)} & ${playerName(state.players, partners.get(id)!)}`;
  return `${names} are a fixed pair — keep them on the same team`;
}

/** Anyone put on a court from the resting list is playing again. */
function backFromRest(players: readonly Player[], putOn: readonly PlayerId[]): Player[] {
  const back = players.filter((p) => putOn.includes(p.id) && p.resting).map((p) => p.id);
  if (back.length === 0) return [...players];
  return levelSitOuts(
    players.map((p) => (back.includes(p.id) ? { ...p, resting: false } : p)),
    back
  );
}
