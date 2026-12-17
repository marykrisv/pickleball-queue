import { fixedPartners } from '../game/fixedPairs';
import {
  GROUP_SIZE,
  groupMatchup,
  groupOf,
  groupPlayers,
  groupSize,
  isFull,
  movingTogether,
  roomOn,
  SIDE_SIZE,
  SIDES,
  sideOf,
  sidePlayers,
} from '../game/lineUp';
import { playerName } from '../game/players';
import { useStore } from '../state/store';
import type { LineUpGroup, PlayerId, TeamSide } from '../types';
import { plural } from '../util';
import { useDragPlayer } from './useDragPlayer';

/**
 * Drop targets, as marked on the page with `data-drop`. A name sits inside a
 * side, which sits inside its line; the innermost one that takes the drop wins.
 */
const NEW_LINE = 'new';
const WAITLIST = 'waitlist';
const lineTarget = (group: LineUpGroup) => `line:${group.id}`;
const sideTarget = (group: LineUpGroup, side: TeamSide) => `side:${group.id}:${side}`;
const nameTarget = (id: PlayerId) => `name:${id}`;

/**
 * Line-up mode: the groups lined up for a court, and the waitlist of everyone
 * who hasn't lined up. A player starts a line of their own or joins someone
 * else's, on their side to partner them or on the other side to play against
 * them — by dragging their name there, or with the menu beside it.
 */
export default function LineUpQueues() {
  const { state, dispatch } = useStore();
  const { groups, waiting, players } = state;
  const partners = fixedPartners(players);
  const name = (id: PlayerId) => playerName(players, id);
  const names = (ids: readonly PlayerId[]) => ids.map(name).join(' & ');
  const lineNumber = (group: LineUpGroup) => groups.indexOf(group) + 1;

  /** The group and side a `side:` target names. */
  const sideFrom = (target: string): { group: LineUpGroup; side: TeamSide } | null => {
    const [, groupId, side] = target.split(':');
    const group = groups.find((g) => g.id === groupId);
    return group && (side === 'A' || side === 'B') ? { group, side } : null;
  };

  /** Everyone who moves with the player: a fixed partner standing with them comes too. */
  const moving = (id: PlayerId) => movingTogether(state, id);

  /** Whether letting the player go over the target would move them anywhere. */
  const canDrop = (id: PlayerId, target: string): boolean => {
    const from = groupOf(groups, id);
    const count = moving(id).length;
    if (target === WAITLIST) return from != null;
    // Alone in the last line already: a new line would change nothing.
    if (target === NEW_LINE) return !(from === groups.at(-1) && from != null && groupSize(from) === count);
    // Onto another lined-up name: the two trade places. A fixed pair can't be
    // parted by trading one of them into another line.
    if (target.startsWith('name:')) {
      const other = target.slice('name:'.length);
      const to = groupOf(groups, other);
      if (from == null || to == null || other === id) return false;
      return from === to || (count === 1 && moving(other).length === 1);
    }
    if (target.startsWith('side:')) {
      const to = sideFrom(target);
      if (!to || roomOn(to.group, to.side) < count) return false;
      return !(to.group === from && sideOf(to.group, id) === to.side);
    }
    const to = groups.find((group) => lineTarget(group) === target);
    return to != null && to !== from && SIDES.some((which) => roomOn(to, which) >= count);
  };

  const { drag, dragProps } = useDragPlayer((id, target) => {
    if (target === NEW_LINE) dispatch({ type: 'LINE_UP', id });
    else if (target === WAITLIST) dispatch({ type: 'LEAVE_GROUP', id });
    else if (target.startsWith('name:')) {
      dispatch({ type: 'SWAP_IN_LINE', a: id, b: target.slice('name:'.length) });
    } else if (target.startsWith('side:')) {
      const to = sideFrom(target);
      if (to) dispatch({ type: 'JOIN_GROUP', id, groupId: to.group.id, side: to.side });
    } else dispatch({ type: 'JOIN_GROUP', id, groupId: target.slice('line:'.length) });
  }, canDrop);

  /** The names being carried: the one dragged and a fixed partner going with them. */
  const carried = drag ? moving(drag.id) : [];

  /** Shows where the name being dragged can go, and where it is now. */
  const dropClass = (target: string, outlined = true) => {
    if (!drag) return '';
    if (drag.over === target) return ' drop-over';
    return outlined && canDrop(drag.id, target) ? ' drop-ready' : '';
  };

  // The sides as they will play: as set, except that two players made a fixed
  // pair after lining up on opposite sides are put together.
  const sidesOf = (group: LineUpGroup): Record<TeamSide, readonly PlayerId[]> => {
    if (!isFull(group)) return { A: group.teamA, B: group.teamB };
    const { teamA, teamB } = groupMatchup(group, partners);
    return { A: teamA, B: teamB };
  };

  const chip = (id: PlayerId) => (
    <span
      key={id}
      className={`lineup-chip lineup-draggable${carried.includes(id) ? ' lineup-dragging' : ''}${dropClass(nameTarget(id), false)}`}
      title="Drag to the other side, onto another name to swap, to another line, or back to the waitlist"
      data-drag-handle
      data-drop={nameTarget(id)}
      {...dragProps(id)}
    >
      {name(id)}
      <button
        className="lineup-leave"
        onClick={() => dispatch({ type: 'LEAVE_GROUP', id })}
        title={`Take ${name(id)} out of this line`}
        aria-label={`Take ${name(id)} out of this line`}
      >
        ✕
      </button>
    </span>
  );

  const side = (group: LineUpGroup, which: TeamSide, ids: readonly PlayerId[]) => (
    <span
      className={`lineup-team${dropClass(sideTarget(group, which))}`}
      data-drop={sideTarget(group, which)}
    >
      {ids.map(chip)}
      {Array.from({ length: SIDE_SIZE - ids.length }, (_, slot) => (
        <span key={slot} className="lineup-chip open">
          open
        </span>
      ))}
    </span>
  );

  // The menu beside a waitlist name: a new line of their own, or any side with
  // room — as someone to partner or someone to play against.
  const sidesWithRoomFor = (count: number) =>
    groups.flatMap((group) =>
      SIDES.filter((which) => roomOn(group, which) >= count).map((which) => ({ group, side: which }))
    );

  return (
    <div className="lineup">
      <div className="queue-card lineup-line">
        <h3>
          Line <span className="count">{groups.length}</span>
        </h3>
        {groups.length === 0 && (
          <div className="lineup-hint">
            No one is lined up yet. Drag a name from the waitlist into a line, or press{' '}
            <strong>Line up</strong> next to it. Others can then join on either side of the{' '}
            <strong>vs</strong>.
          </div>
        )}
        <ol className="lineup-groups">
          {groups.map((group, i) => {
            const sides = sidesOf(group);
            const missing = GROUP_SIZE - groupSize(group);
            return (
              <li
                key={group.id}
                className={`lineup-group${isFull(group) ? ' full' : ''}${dropClass(lineTarget(group), false)}`}
                data-drop={lineTarget(group)}
              >
                <span className="lineup-number">{i + 1}</span>
                <span className="lineup-teams">
                  {side(group, 'A', sides.A)}
                  <span className="lineup-vs">vs</span>
                  {side(group, 'B', sides.B)}
                </span>
                <span className="lineup-status">
                  {isFull(group) ? 'Ready — next free court' : `Needs ${missing} more`}
                </span>
              </li>
            );
          })}
          {/* Always one empty line at the back, so a name can skip the lines ahead. */}
          <li className={`lineup-group lineup-new${dropClass(NEW_LINE)}`} data-drop={NEW_LINE}>
            <span className="lineup-number">{groups.length + 1}</span>
            <span className="lineup-new-label">Next line — drag a name here to start it</span>
          </li>
        </ol>
      </div>

      <div className={`queue-card initial${dropClass(WAITLIST)}`} data-drop={WAITLIST}>
        <h3>
          Waitlist <span className="count">{waiting.length}</span>
        </h3>
        {waiting.length === 0 ? (
          <div className="queue-list-empty">—</div>
        ) : (
          <ul className="lineup-waitlist">
            {waiting.map((id) => {
              const partnerId = partners.get(id);
              const openSides = sidesWithRoomFor(moving(id).length);
              const partnerChoices = openSides.filter(({ group, side: s }) => sidePlayers(group, s).length > 0);
              const opponentChoices = openSides.filter(({ group, side: s }) => sidePlayers(group, s).length === 0);
              return (
                <li
                  key={id}
                  className={`lineup-draggable${carried.includes(id) ? ' lineup-dragging' : ''}`}
                  {...dragProps(id)}
                >
                  <span className="lineup-grip" title="Drag into a line" aria-hidden="true" data-drag-handle>
                    ⠿
                  </span>
                  <span className="lineup-name">
                    {name(id)}
                    {partnerId != null && (
                      <span className="pair-mark" title={`Fixed pair with ${name(partnerId)}`}>
                        🔗 {name(partnerId)}
                      </span>
                    )}
                  </span>
                  <span className="lineup-actions">
                    <select
                      className="lineup-join"
                      aria-label={`Add ${name(id)} to a line`}
                      value=""
                      onChange={(e) => {
                        if (e.target.value === NEW_LINE) return dispatch({ type: 'LINE_UP', id });
                        const to = sideFrom(e.target.value);
                        if (to) dispatch({ type: 'JOIN_GROUP', id, groupId: to.group.id, side: to.side });
                      }}
                    >
                      <option value="">Join a line…</option>
                      <option value={NEW_LINE}>A new line (line {groups.length + 1})</option>
                      {partnerChoices.length > 0 && (
                        <optgroup label="Team up with">
                          {partnerChoices.map(({ group, side: s }) => (
                            <option key={sideTarget(group, s)} value={sideTarget(group, s)}>
                              {names(sidePlayers(group, s))} (line {lineNumber(group)})
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {opponentChoices.length > 0 && (
                        <optgroup label="Play against">
                          {opponentChoices.map(({ group, side: s }) => (
                            <option key={sideTarget(group, s)} value={sideTarget(group, s)}>
                              {names(groupPlayers(group))} (line {lineNumber(group)},{' '}
                              {roomOn(group, s)} {plural(roomOn(group, s), 'spot')})
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    <button
                      className="btn-ghost lineup-btn"
                      onClick={() => dispatch({ type: 'LINE_UP', id })}
                      title={`Start the next line with ${name(id)}`}
                    >
                      Line up
                    </button>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {drag && (
        <div className="lineup-ghost" style={{ left: drag.x, top: drag.y }}>
          {names(carried)}
        </div>
      )}
    </div>
  );
}
