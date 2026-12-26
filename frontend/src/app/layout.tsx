import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";

export const metadata: Metadata = {
  title: "CampusOS — CSE Department Operating System",
  description: "AI-powered, modular Campus Management System for the Dept. of CSE",
};

const THEME_INIT_SCRIPT = `(function(){try{var m=localStorage.getItem('campusos_theme')||'system';var d=m==='dark'||(m==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.setAttribute('data-theme',d?'dark':'light');}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="min-h-screen antialiased">
        <ThemeProvider>
          <div id="campus-reveal-stage" className="campus-reveal-stage">
            {children}
          </div>
        </ThemeProvider>
      </body>
    </html>
  );
}