@echo off
REM Run this ONCE from the repo folder, AFTER you applied the update and "npm run build" worked.
REM It only changes what Git tracks. Your local files (.env, node_modules) are kept.
echo Untracking secrets and node_modules from Git...
git rm --cached --quiet .env
git rm -r --cached --quiet node_modules
echo Removing unused duplicate TypeScript copies (the app uses the .js/.jsx files)...
git rm -f --quiet "src/App.tsx"
git rm -f --quiet "src/components/analytics/InsightsPage.tsx"
git rm -f --quiet "src/components/chatbot/AIChat.tsx"
git rm -f --quiet "src/components/common/ErrorBoundary.tsx"
git rm -f --quiet "src/components/history/HistoryPage.tsx"
git rm -f --quiet "src/components/landing/LandingPage.tsx"
git rm -f --quiet "src/components/modals/SessionModals.tsx"
git rm -f --quiet "src/components/navbar/Navbar.tsx"
git rm -f --quiet "src/components/onboarding/HowItWorksModal.tsx"
git rm -f --quiet "src/components/onboarding/Onboarding.tsx"
git rm -f --quiet "src/components/planner/PlannerPage.tsx"
git rm -f --quiet "src/components/timer/AmbientPanel.tsx"
git rm -f --quiet "src/components/timer/GoalCard.tsx"
git rm -f --quiet "src/components/timer/PomoSettings.tsx"
git rm -f --quiet "src/components/timer/ShortcutsCard.tsx"
git rm -f --quiet "src/components/timer/TimerPage.tsx"
git rm -f --quiet "src/components/timer/TimerRing.tsx"
git rm -f --quiet "src/components/tracker/TrackerPage.tsx"
git rm -f --quiet "src/context/AppContext.tsx"
git rm -f --quiet "src/hooks/useAmbientSound.ts"
git rm -f --quiet "src/hooks/useAnalytics.ts"
git rm -f --quiet "src/hooks/useKeyboardShortcuts.ts"
git rm -f --quiet "src/hooks/useLocalStorage.ts"
git rm -f --quiet "src/hooks/useNotifications.ts"
git rm -f --quiet "src/hooks/usePoseDetection.ts"
git rm -f --quiet "src/hooks/useSwipeNav.ts"
git rm -f --quiet "src/hooks/useTheme.ts"
git rm -f --quiet "src/hooks/useTimer.ts"
git rm -f --quiet "src/hooks/useVoicePlanner.ts"
git rm -f --quiet "src/main.tsx"
git rm -f --quiet "src/utils/analytics.ts"
git rm -f --quiet "src/utils/audio.ts"
git rm -f --quiet "src/utils/burnout.ts"
git rm -f --quiet "src/utils/constants.ts"
git rm -f --quiet "src/utils/export.ts"
git rm -f --quiet "src/utils/helpers.ts"
git rm -f --quiet "src/utils/mediapipe.ts"
git rm -f --quiet "src/utils/notifications.ts"
git rm -f --quiet "src/utils/planner.ts"
git rm -f --quiet "src/utils/storage.ts"
git rm -f --quiet "src/utils/subjectDetect.ts"
echo.
echo Done. Now run:  git add -A  then  git commit -m "Better phone detection, cleanup"  then  git push
pause
