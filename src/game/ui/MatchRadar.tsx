import type { MatchState } from "../sim/football";
import type { Kit } from "../scene/palette";

export default function MatchRadar({ state, kits }: { state: MatchState; kits: [Kit, Kit] }) {
  return <svg className="football-radar" viewBox="-35 -24 70 48" role="img" aria-label="Positions des joueurs et du ballon">
    <rect x="-32" y="-21" width="64" height="42" className="radar-lines" />
    <path d="M0 -21V21M-32 -9H-24V9H-32M32 -9H24V9H32" className="radar-lines" />
    <circle r="5" className="radar-lines" />
    {state.players.map(p => <circle key={p.id} cx={p.x} cy={p.z} r={state.selected[p.side] === p.id ? 1.7 : 1.1} className="radar-player" data-kit={kits[p.side]} />)}
    <circle cx={state.ball.x} cy={state.ball.z} r="1" className="radar-ball" />
  </svg>;
}