import "./globals.css";

export const metadata = {
  title: "TimeTrack · Personal Activity Tracker",
  description: "Track your activities and review how you spend your time.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
