// The instruction an image model gets for one room style. Server-side only; never sent to the app.
// The structure of the person's room is kept (walls, windows, doors, ceiling, camera); furniture and finishes change.
const words = (code) => (code || '').replace(/^(paint|laminate|high-gloss)-/, '').replace(/-/g, ' ')

export function promptFor(roomName, st) {
  const t = st.theme || {}
  const walls = st.walls || t.walls || {}
  const curtain = st.curtain || t.curtain
  const parts = [
    `Redesign this ${roomName.toLowerCase()} as a finished HomeLane interior in the "${st.name}" look (${(st.words || []).join(', ')}).`,
    walls.body && `Walls painted ${words(walls.body)}, one feature wall in ${words(walls.accent)}.`,
    st.kind === 'living' && 'A three-seater sofa with a centre table, an easy chair, a TV wall unit and a dining set for four.',
    st.kind === 'bed' && `A ${st.for === 'kids' ? "kids' bed" : 'queen bed with an upholstered headboard'}, bedside tables and a floor-to-ceiling wardrobe` +
      (st.wardrobe ? ` in ${words(st.wardrobe[0])} with ${words(st.wardrobe[1])} accents.` : '.'),
    st.kind === 'kitchen' && 'Modular kitchen cabinets, a stone worktop and a tiled splash' + (st.fronts && st.fronts.wall ? `, upper cabinets in ${words(st.fronts.wall)}.` : '.'),
    curtain && `${curtain.look} curtains.`,
    'Light marble tile floor. No white or whitewash walls or cabinets.',
    'Keep the room exactly as it is: the same walls, windows, doors, ceiling, size and camera angle. Change only the furniture, finishes, colours and lighting.',
    'Photorealistic, soft natural daylight, no people, no text.',
  ]
  return parts.filter(Boolean).join(' ')
}
