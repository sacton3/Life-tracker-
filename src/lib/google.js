// What to say when Google sends the browser back after "Connect Google".
export const TOLD = {
  ok: 'Google is connected.',
  no: 'Nothing was connected, because the request was turned down in Google.',
  late: 'That sign-in ran out. Press Connect Google again.',
  partial: 'Google needs both calendar boxes ticked. Press Connect Google and tick them both.',
  api: 'The Google Calendar API is off in your Google project. Turn it on, then press Connect Google again.',
  failed: 'Google didn’t finish the sign-in. Press Connect Google again.',
};
export const told = (arg) => (arg?.startsWith('google-') ? TOLD[arg.slice(7)] || '' : '');
