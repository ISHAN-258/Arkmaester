// ── Arkmaester — App-wide constants ───────────────────────────────────────

export const APP_NAME    = "Arkmaester";
export const APP_TAGLINE = "Conquer the Chaos. Settle the Score.";

export const SUBJ_COLORS = [
  "#00d4ff","#00e896","#ffb700","#ff6b9d",
  "#8b5cf6","#fb923c","#34d399","#60a5fa",
];

const named = (names) => names.map((name, i) => ({ id: i + 1, name, color: SUBJ_COLORS[i % SUBJ_COLORS.length], target: 10, manualHours: 0 }));
export const STARTER = {
  student: named(["Maths", "Science", "English"]),
  office: named(["Project work", "Meetings", "Email and calls"]),
};
export const DEF_SUBJ = [];
export const DEF_TASKS = [];

export const DEF_POMO_MINS = { focus:25, short:5, long:15 };
export const POMO_PRESETS  = [15, 25, 45, 60];

export const SOUND_OPTIONS = [
  { id:"piano", label:"Piano",  sub:"Warm ascending chords"     },
  { id:"bell",  label:"Bell",   sub:"Crystalline triangle wave" },
  { id:"beep",  label:"Beep",   sub:"Classic square pulse"      },
];

export const TASK_PRIORITIES = ["high","medium","low"];

export const FEATURES = [
  { icon:"🎙", title:"Voice Planner", desc:"Speak your tasks naturally. Arkmaester parses your voice into prioritised to-dos instantly." },
  { icon:"⏱", title:"Focus Timer", desc:"Pomodoro system with global timer that persists across all pages. Audio alerts and browser notifications." },
  { icon:"👁", title:"Posture Detection", desc:"MediaPipe BlazePose tracks your posture and phone usage in real time, alerting you before bad habits set in." },
  { icon:"📋", title:"Smart Scheduling", desc:"AI-powered daily planner auto-organises tasks by priority, detects subjects, and builds your optimal routine." },
  { icon:"📊", title:"Analytics Dashboard", desc:"28-day heatmap, weekly charts, peak hour analysis, and subject breakdowns all powered by your real data." },
  { icon:"🤖", title:"AI Insights", desc:"Arkmaester analyses your patterns and delivers personalised productivity intelligence and burnout warnings." },
  { icon:"🧾", title:"Session Reports", desc:"Every study session is logged with duration, subject, notes, and exportable as CSV or TXT." },
  { icon:"🔥", title:"Productivity Streaks", desc:"Visual streak calendar and milestone celebrations with confetti to keep you consistently motivated." },
];

export const NAV_ITEMS = [
  { id:"home",     label:"Home"     },
  { id:"study",    label:"Timer"    },
  { id:"tracker",  label:"Tracker"  },
  { id:"planner",  label:"Planner"  },
  { id:"insights", label:"Insights" },
  { id:"history",  label:"History"  },
  { id:"chat",     label:"AI Chat"  },
];

export const HEALTH_WEIGHTS  = { posture:.35, focus:.30, consistency:.20, distraction:.15 };
export const BREAK_THRESHOLDS = { postureWarn:65, focusWarn:60, sessionCount:4 };

// Legacy mode labels (used in useTimer)
export const ML = { focus:"Focus", short:"Short Break", long:"Long Break" };
