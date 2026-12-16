import { useState } from "react";

// Practice questions: tap an option, see right/wrong and a one-line reason.
export default function Quiz({ questions = [] }) {
  const [picked, setPicked] = useState({});
  const answered = Object.keys(picked).length;
  const score = questions.reduce((s, q, i) => s + (picked[i] === q.answer ? 1 : 0), 0);

  return (
    <div className="quiz">
      <div className="quiz-score">
        {answered ? <>Score: <b>{score}</b> / {answered} answered</> : <>Tap an option to check your answer</>}
        {answered > 0 && <button className="btn-ghost suite-mini" onClick={() => setPicked({})}>Reset</button>}
      </div>
      {questions.map((q, i) => {
        const done = picked[i] !== undefined;
        return (
          <div key={i} className="quiz-q">
            <div className="quiz-qt"><span>{i + 1}.</span> {q.q}</div>
            <div className="quiz-opts">
              {(q.options || []).map((o, j) => {
                let cls = "quiz-opt";
                if (done && j === q.answer) cls += " right";
                else if (done && j === picked[i]) cls += " wrong";
                return (
                  <button key={j} className={cls} disabled={done} onClick={() => setPicked((p) => ({ ...p, [i]: j }))}>
                    <b>{"ABCD"[j]}</b> {o}
                  </button>
                );
              })}
            </div>
            {done && q.explain && <div className="quiz-ex">{picked[i] === q.answer ? "✓ " : "✗ "}{q.explain}</div>}
          </div>
        );
      })}
    </div>
  );
}
