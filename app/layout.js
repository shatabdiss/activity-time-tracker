import "./globals.css";

export const metadata = {
  title: "DayFlow – Activity & Reflection Tracker",
  applicationName: "DayFlow",
  description: "A personal space to track your time, organize daily activities, and save meaningful thoughts.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
