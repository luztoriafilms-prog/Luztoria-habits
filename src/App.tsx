import { MotionConfig } from 'framer-motion';
import { HashRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './app/AppShell';
import { Intro } from './components/brand/Intro';
import { UpdatePrompt } from './app/UpdatePrompt';
import { JournalPage } from './features/journal/JournalPage';
import { VisionPage } from './features/vision/VisionPage';
import { GoalEditor } from './features/vision/GoalEditor';
import { SchedulePage } from './features/day/SchedulePage';
import { FocusPage } from './features/focus/FocusPage';
import { FinancePage } from './features/finance/FinancePage';
import { TxEditor } from './features/finance/TxEditor';
import { CategoriesPage } from './features/finance/CategoriesPage';
import { ReviewPage } from './features/review/ReviewPage';
import { SettingsPage } from './features/settings/SettingsPage';
import { ProgressPage } from './features/progress/ProgressPage';
import { MorePage } from './app/MorePage';
import { BookPage } from './features/reading/BookPage';
import { TrainingPage } from './features/training/TrainingPage';
import { ReadingPage } from './features/reading/ReadingPage';
import { LogPage } from './features/log/LogPage';
import { TodayPage } from './features/today/TodayPage';
import { HabitsPage } from './features/habits/HabitsPage';
import { HabitEditor } from './features/habits/HabitEditor';

export default function App() {
  return (
    // reducedMotion="user": si el sistema pide menos movimiento, Framer Motion lo respeta.
    <MotionConfig reducedMotion="user">
      <Intro />
      <UpdatePrompt />
      <HashRouter>
        <Routes>
          <Route element={<AppShell />}>
            <Route index element={<TodayPage />} />
            <Route path="habitos" element={<HabitsPage />} />
            <Route path="habitos/nuevo" element={<HabitEditor />} />
            <Route path="habitos/:id" element={<HabitEditor />} />
            <Route path="registro/:id" element={<LogPage />} />
            <Route path="progreso" element={<ProgressPage />} />
            <Route path="lectura" element={<ReadingPage />} />
            <Route path="entreno" element={<TrainingPage />} />
            <Route path="lectura/:id" element={<BookPage />} />
            <Route path="journal" element={<JournalPage />} />
            <Route path="journal/:date" element={<JournalPage />} />
            <Route path="horario" element={<SchedulePage />} />
            <Route path="focus" element={<FocusPage />} />
            <Route path="finanzas" element={<FinancePage />} />
            <Route path="finanzas/nuevo" element={<TxEditor />} />
            <Route path="finanzas/categorias" element={<CategoriesPage />} />
            <Route path="finanzas/:id" element={<TxEditor />} />
            <Route path="revision" element={<ReviewPage />} />
            <Route path="revision/:week" element={<ReviewPage />} />
            <Route path="ajustes" element={<SettingsPage />} />
            <Route path="vision" element={<VisionPage />} />
            <Route path="vision/meta/nueva" element={<GoalEditor />} />
            <Route path="vision/meta/:id" element={<GoalEditor />} />
            <Route path="mas" element={<MorePage />} />
            <Route path="*" element={<TodayPage />} />
          </Route>
        </Routes>
      </HashRouter>
    </MotionConfig>
  );
}
