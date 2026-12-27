import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router';
import { ApiError } from './api/client';
import { Layout } from './Layout';
import { BoardPage } from './pages/Board';
import { BookingPage, EditBookingPage } from './pages/Booking';
import { BookingsPage } from './pages/Bookings';
import { EquipmentPage } from './pages/Equipment';
import { JoinPage } from './pages/Join';
import { ModelPage } from './pages/Model';
import { NewBookingPage } from './pages/NewBooking';
import { SignInPage } from './pages/SignIn';
import { SignUpPage } from './pages/SignUp';
import { StaffPage } from './pages/Staff';
import { WelcomePage } from './pages/Welcome';

const queries = new QueryClient({
  defaultOptions: {
    queries: { retry: (count, error) => count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500) },
  },
});

window.addEventListener('signed-out', () => queries.setQueryData(['me'], null));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<WelcomePage />} />
          <Route path="/sign-in" element={<SignInPage />} />
          <Route path="/sign-up" element={<SignUpPage />} />
          <Route path="/join" element={<JoinPage />} />
          <Route element={<Layout />}>
            <Route path="/board" element={<BoardPage />} />
            <Route path="/bookings" element={<BookingsPage />} />
            <Route path="/bookings/new" element={<NewBookingPage />} />
            <Route path="/bookings/:id" element={<BookingPage />} />
            <Route path="/bookings/:id/edit" element={<EditBookingPage />} />
            <Route path="/equipment" element={<EquipmentPage />} />
            <Route path="/equipment/:id" element={<ModelPage />} />
            <Route path="/staff" element={<StaffPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
