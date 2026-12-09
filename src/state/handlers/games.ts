// Finishing games and editing who is on a court.

import { emptyCourt, isPlaying, startGame } from '../../game/courts';
import { autoFillCourts } from '../../game/fillCourts';
import { fixedPartners } from '../../game/fixedPairs';
import { removeFromLines } from '../../game/lines';
import { findPlayer, playerName } from '../../game/players';
import { applyResult, gameRecord } from '../../game/results';
import { recordPairings } from '../../game/roundRobin';
import { isScore } from '../../game/scores';
import { planWinnersStayGame, STREAK_LIMIT } from '../../game/winnersStay';
import type { ActiveCourt, AppState, Court, PlayerId, Team } from '../../types';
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
  return autoFillCourts(movePlayersOn(recorded, courtIdx, court, winners, losers));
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

    case 'winnersStay':
      return winnersStayOn(state, courtIdx, court, winners, losers);
  }
}

/**
 * Winners stay: the losers go to the back of the line, and the winners stay on
 * and split unless they have reached the streak limit. A fixed pair stays or
 * leaves as one, and never splits.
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

  let leaving: PlayerId[];
  if (winnersAreFixedPair) leaving = winners.some(reachedLimit) ? [...winners] : [];
  else leaving = winners.filter(reachedLimit);
  const staying = without(winners, leaving);
  const waiting = [...state.waiting, ...losers, ...leaving];
  // Coming off the court ends the streak.
  const players = state.players.map((p) =>
    leaving.includes(p.id) ? { ...p, consecutiveWins: 0 } : p
  );

  const nextGame = planWinnersStayGame({ staying, winnersAreFixedPair, waiting, partners, players });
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

  // A fixed pair can't be put on opposite teams, or on court without each other.
  const partners = fixedPartners(state.players);
  for (const team of [teamA, teamB]) {
    for (const id of team) {
      const partnerId = partners.get(id);
      if (partnerId != null && !team.includes(partnerId)) {
        const names = `${playerName(state.players, id)} & ${playerName(state.players, partnerId)}`;
        return withToast(state, `${names} are a fixed pair — keep them on the same team`);
      }
    }
  }

  const before = [...court.teamA, ...court.teamB];
  const after = [...teamA, ...teamB];
  const takenOff = without(before, after);
  const putOn = without(after, before);

  const next = removeFromLines(state, putOn);
  return {
    ...next,
    undoStack: undoStackWith(state, `Edit Court ${court.id} players`),
    waiting: [...takenOff, ...next.waiting],
    courts: replaceAt(state.courts, courtIdx, { ...court, teamA, teamB }),
  };
}
