import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
export const metadata: Metadata = { title: { default: "Puja Sathi | Sacred traditions, made simple", template: "%s | Puja Sathi" }, description: "Book experienced Brahmins and authentic Hindu puja services for your home, family and special occasions. Puja-only and complete samagri packages available.", keywords: ["puja booking", "Brahmin booking", "pandit", "puja at home", "Puja Sathi", "Kolkata"], openGraph: { title: "Puja Sathi | Sacred traditions, made simple", description: "Bring divine blessings to your home.", type: "website", images: ["/images/hero-puja.jpg"] } };
export default function RootLayout({ children }: { children: ReactNode }) { return <html lang="en"><body>{children}</body></html>; }
