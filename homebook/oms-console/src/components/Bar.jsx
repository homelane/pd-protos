// A proportion bar for a table cell. v of `of`, never over full.
export const Bar = ({ v, of }) => (
  <span className="split__bar">
    <i style={{ width: `${of ? Math.min(100, (v / of) * 100) : 0}%` }} />
  </span>
)
