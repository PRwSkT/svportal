'use client';

import dynamic from 'next/dynamic';

const GlobalNongFahBot = dynamic(
  () => import('./GlobalNongFahBot').then((mod) => mod.GlobalNongFahBot),
  { ssr: false }
);

export function LazyGlobalNongFahBot() {
  return <GlobalNongFahBot />;
}
