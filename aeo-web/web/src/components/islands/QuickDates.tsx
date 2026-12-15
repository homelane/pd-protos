import { useState } from 'react';
import { isoDate } from '../../lib/schedule';
import { setAnswers } from '../../lib/profile';
import { now } from '../../lib/clock';

const inMonths = (n: number) => { const x = now(); x.setMonth(x.getMonth() + n); return isoDate(x); };

// Two questions that give any widget the customer's dates. Saves to the home
// profile, so the planner and every other widget see the same answers.
export default function QuickDates({ lead }: { lead: string }) {
  const [move, setMove] = useState<string | null>(null);
  const [keys, setKeys] = useState<'have' | 'date' | null>(null);
  const [keysDate, setKeysDate] = useState('');

  const save = (m: string | null, k: typeof keys, kd: string) => {
    if (!m || !k || (k === 'date' && !kd)) return;
    setAnswers({ moveIn: m, keys: k === 'have' ? 'have' : kd });
  };

  return (
    <div>
      <p>{lead}</p>
      <p className="q">When do you want to move in?</p>
      <div className="chips" role="group" aria-label="Move-in">
        {[3, 4, 6].map((n) => <button key={n} type="button" className="chip" aria-pressed={move === inMonths(n)} onClick={() => { setMove(inMonths(n)); save(inMonths(n), keys, keysDate); }}>In {n} months</button>)}
        <button type="button" className="chip" aria-pressed={move === 'asap'} onClick={() => { setMove('asap'); save('asap', keys, keysDate); }}>As soon as possible</button>
      </div>
      <p className="q">When do you get the keys?</p>
      <div className="chips" role="group" aria-label="Keys">
        <button type="button" className="chip" aria-pressed={keys === 'have'} onClick={() => { setKeys('have'); save(move, 'have', keysDate); }}>I have them</button>
        <button type="button" className="chip" aria-pressed={keys === 'date'} onClick={() => setKeys('date')}>On a date</button>
      </div>
      {keys === 'date' && (
        <div className="field" style={{ maxWidth: 260 }}>
          <label htmlFor="qd-keys">Keys date</label>
          <input id="qd-keys" type="date" value={keysDate} onChange={(e) => { setKeysDate(e.target.value); save(move, 'date', e.target.value); }} />
        </div>
      )}
    </div>
  );
}
