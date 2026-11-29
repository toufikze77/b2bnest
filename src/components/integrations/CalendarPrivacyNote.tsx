import { Link } from 'react-router-dom';

/** The in-product privacy notice on the Google and Outlook calendar cards (Google OAuth verification), linking to the
 *  Privacy Policy's calendar section. */
export const CALENDAR_PRIVACY_NOTE = 'B2BNEST creates and updates only the events it adds for your tasks.';

const CalendarPrivacyNote = () => (
  <p className="text-xs text-muted-foreground" data-testid="calendar-privacy-note">
    {CALENDAR_PRIVACY_NOTE} See our{' '}
    <Link to="/privacy#calendars" className="underline hover:text-foreground">Privacy Policy</Link>.
  </p>
);

export default CalendarPrivacyNote;
