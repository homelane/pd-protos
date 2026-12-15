// Reads one assumption's value; a missing one is a bug in the data, not something to default.
export const v = (a, key) => {
  const x = a.values[key];
  if (!x) throw new Error(`Missing assumption: ${key}`);
  return x.value;
};
