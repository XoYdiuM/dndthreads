/** A small timeline that exercises most of the model. No real campaign data. */
export function fixture(over = {}) {
  return {
    format: 'threads-timeline', version: 1, id: 'tl-fx', title: 'Fixture', subtitle: 'For tests', dayLabel: 'Day', dayCount: 10,
    publishedAt: '2026-01-01T00:00:00.000Z',
    lanes: [
      { id: 'A', name: 'Alpha', color: '#C0566E', now: 6, roster: true },
      { id: 'B', name: 'Beta', color: '#4F7DB8', now: 6, roster: true },
      { id: 'W', name: 'World', color: '#C08A2E', now: null, roster: false },
    ],
    events: [
      { id: 'a1', lane: 'A', day: 1, title: 'Alpha sets out', where: 'Port', summary: 'They leave.', beats: ['Pack', 'Sail'], quotes: [{ who: 'Ann', text: 'Onward' }], secret: 'hidden truth' },
      { id: 'a3', lane: 'A', day: 3, title: 'Alpha storm', summary: 'Rain all day.' },
      { id: 'b1', lane: 'B', day: 1, title: 'Beta wakes', beats: ['Coffee'] },
      { id: 'b3', lane: 'B', day: 3, title: 'Beta meets Cara', summary: 'A stranger joins.' },
      { id: 'w2', lane: 'W', day: 2, title: 'Comet' },
      { id: 'a6', lane: 'A', day: 6, title: 'Alpha camp' },
      { id: 'b6', lane: 'B', day: 6, title: 'Beta camp' },
    ],
    crossings: [{ id: 'x1', from: { lane: 'A', day: 3 }, to: { lane: 'B', day: 3 }, text: 'Letters cross' }],
    spans: [],
    dayNotes: { 2: 'A quiet day' },
    characters: [
      { id: 'c-ann', name: 'Ann', memberships: [{ lane: 'A', from: 1, to: null }] },
      { id: 'c-bo', name: 'Bo', memberships: [{ lane: 'A', from: 1, to: 3 }, { lane: 'B', from: 3, to: null }] },
      { id: 'c-cara', name: 'Cara', memberships: [{ lane: 'B', from: 3, to: null }] },
      { id: 'c-dov', name: 'Dov', memberships: [{ lane: 'B', from: 1, to: 3, note: 'dies' }] },
      { id: 'c-eve', name: 'Eve', memberships: [{ lane: 'A', from: 1, to: 2, note: 'scouts ahead' }, { lane: 'A', from: 5, to: null }] },
    ],
    ...over,
  };
}
