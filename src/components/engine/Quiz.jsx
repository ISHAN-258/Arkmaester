import { used } from "../../utils/usage.js";
import { noteAnswer } from "../../utils/quizLog.js";

const NONE = [];
export const MOST = 60;   // questions kept for one chapter

// Practice questions: tap an option, see right/wrong and a one-line reason. After them, ten new ones from the same chapter.
export default function Quiz({ questions = NONE, chapter, picked, setPicked, more, onMore }) {
  const answered = Object.keys(picked).length, all = questions.length > 0 && answered === questions.length;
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
            <div className="quiz-qt"><span>{i + 1}.</span> <bdi translate="no">{q.q}</bdi></div>
            <div className="quiz-opts">
              {(q.options || []).map((o, j) => {
                let cls = "quiz-opt";
                if (done && j === q.answer) cls += " right";
                else if (done && j === picked[i]) cls += " wrong";
                return (
                  <button key={j} className={cls} disabled={done} onClick={() => { noteAnswer(q, j === q.answer, chapter); used("quiz"); setPicked((p) => ({ ...p, [i]: j })); }}>
                    <b>{"ABCDEF"[j]}</b> <bdi translate="no">{o}</bdi>
                  </button>
                );
              })}
            </div>
            {done && q.explain && <div className="quiz-ex">{picked[i] === q.answer ? "✓ " : "✗ "}{q.explain}</div>}
          </div>
        );
      })}
      <div className="quiz-more" data-busy={more.busy}>
        {all && <p><b>{score} of {questions.length} right.</b> {score / questions.length >= 0.8 ? "You know this chapter well." : "Read the reasons above once more, then try new ones."}</p>}
        {more.none ? <p>No more good questions are left in this chapter. The ones above cover it.</p>
          : questions.length >= MOST ? <p>That is {MOST} questions from one chapter. Time for the next one.</p>
          : <button className={all ? "btn-p" : "btn-o"} disabled={more.busy} onClick={onMore}>{more.busy ? "Writing new questions…" : questions.length ? "Give me 10 more questions" : "Make 10 questions"}</button>}
        {more.busy && <p>Reading your chapter again. This takes about half a minute.</p>}
        {more.err && <div className="ab bad" role="alert">{more.err}</div>}
      </div>
    </div>
  );
}
