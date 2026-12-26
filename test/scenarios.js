// Fixed cases of the settling: what is owed, and exactly which transfers come out.
// debts, paid, transfers: [from, to, amount]; a transfer's 4th value is the part that was owed to somebody else.
export const SCENARIOS = [
  {
    title: 'one receiver, only own debt',
    debts: [['Anna', 'Dora', 5000], ['Bela', 'Dora', 3000]],
    transfers: [['Anna', 'Dora', 5000, 0], ['Bela', 'Dora', 3000, 0]],
  },
  {
    title: 'one receiver, all of it was owed to somebody else',
    debts: [['Anna', 'Bela', 5000], ['Bela', 'Dora', 5000]],
    transfers: [['Anna', 'Dora', 5000, 5000]],
  },
  {
    title: 'one receiver, a part was owed to somebody else',
    debts: [['Anna', 'Bela', 5000], ['Bela', 'Dora', 5000], ['Anna', 'Dora', 2000]],
    transfers: [['Anna', 'Dora', 7000, 5000]],
  },
  {
    title: 'several receivers, only own debts',
    debts: [['Anna', 'Dora', 5000], ['Anna', 'Bela', 3000]],
    transfers: [['Anna', 'Bela', 3000, 0], ['Anna', 'Dora', 5000, 0]],
  },
  {
    title: 'several receivers, a part was owed to somebody else',
    debts: [['Anna', 'Bela', 9000], ['Bela', 'Dora', 4000], ['Anna', 'Cili', 2000]],
    transfers: [['Anna', 'Bela', 5000, 0], ['Anna', 'Cili', 2000, 0], ['Anna', 'Dora', 4000, 4000]],
  },
  {
    title: 'debts in a circle: nobody pays',
    debts: [['Anna', 'Bela', 4000], ['Bela', 'Cili', 4000], ['Cili', 'Anna', 4000]],
    transfers: [],
  },
  {
    title: 'two owe each other: only the difference',
    debts: [['Anna', 'Bela', 9000], ['Bela', 'Anna', 4000]],
    transfers: [['Anna', 'Bela', 5000, 0]],
  },
  {
    title: 'who owes one wallet pays only that one',
    debts: [['Anna', 'Dora', 17000], ['Bela', 'Dora', 18000], ['Cili', 'Dora', 16000], ['Bela', 'Erik', 10000], ['Cili', 'Erik', 10000]],
    transfers: [['Anna', 'Dora', 17000, 0], ['Bela', 'Dora', 8000, 0], ['Bela', 'Erik', 20000, 10000], ['Cili', 'Dora', 26000, 10000]],
  },
  {
    title: 'two receivers, a part goes over from one to the other',
    debts: [['Anna', 'Dora', 18000], ['Anna', 'Erik', 10000], ['Bela', 'Dora', 15000], ['Bela', 'Erik', 10000]],
    transfers: [['Anna', 'Dora', 28000, 10000], ['Bela', 'Dora', 5000, 0], ['Bela', 'Erik', 20000, 10000]],
  },
  {
    title: 'the payer is owed too',
    debts: [['Anna', 'Bela', 5000], ['Bela', 'Dora', 9000]],
    transfers: [['Anna', 'Dora', 5000, 5000], ['Bela', 'Dora', 4000, 0]],
  },
  {
    title: 'an advance counts before the transfers are made',
    debts: [['Anna', 'Dora', 9000], ['Bela', 'Dora', 6000]],
    paid: [['Anna', 'Dora', 4000]],
    transfers: [['Anna', 'Dora', 5000, 0], ['Bela', 'Dora', 6000, 0]],
  },
  {
    title: 'somebody has paid: the others stay as they were',
    debts: [['Anna', 'Dora', 17000], ['Bela', 'Dora', 18000], ['Cili', 'Dora', 16000], ['Bela', 'Erik', 10000], ['Cili', 'Erik', 10000]],
    paid: [['Bela', 'Erik', 20000], ['Bela', 'Dora', 8000]],
    transfers: [['Anna', 'Dora', 17000, 0], ['Cili', 'Dora', 26000, 10000]],
  },
  {
    title: 'not merged: everyone pays whom they owe', simplify: false,
    debts: [['Anna', 'Bela', 5000], ['Bela', 'Dora', 5000], ['Anna', 'Dora', 2000]],
    transfers: [['Anna', 'Bela', 5000, 0], ['Anna', 'Dora', 2000, 0], ['Bela', 'Dora', 5000, 0]],
  },
];

const NAMES = ['Anna', 'Bela', 'Cili', 'Dora', 'Erik'];

export function scenarioState({ title, debts, paid = [], simplify = true }) {
  const used = NAMES.filter((n) => debts.some((d) => d.includes(n)));
  const id = (name) => (NAMES.indexOf(name) + 1) * 10;
  return {
    v: 3, title, cur: 'HUF', simplify,
    wallets: used.map((name) => ({ id: id(name), name, people: [{ id: id(name) + 1, name }], cash: true })),
    pools: [],
    items: [
      ...debts.map(([from, to, amount], i) => ({ id: 101 + i, t: 'd', name: `${from} - ${to}`, from: id(from), to: id(to), amount })),
      ...paid.map(([from, to, amount], i) => ({ id: 201 + i, t: 'p', from: id(from), to: id(to), amount })),
    ],
  };
}
