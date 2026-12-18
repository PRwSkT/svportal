import AttendanceClient from './AttendanceClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export default async function AttendancePage() {
  return (
    <div className="min-h-[calc(100vh-64px)] bg-gradient-to-b from-background via-background to-surface py-5 sm:py-8 pb-[max(6.5rem,env(safe-area-inset-bottom))] flex flex-col items-center">
      <div className="max-w-2xl w-full px-4">
        <AttendanceClient />
      </div>
    </div>
  );
}
