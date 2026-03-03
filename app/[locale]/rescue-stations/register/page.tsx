import { setRequestLocale } from 'next-intl/server';

import { RescueStationRegisterForm } from '@/components/rescue-station-register-form';

interface PageProps {
  params: Promise<{ locale: string }>;
}

export default async function RescueStationsRegisterPage({ params }: PageProps) {
  const { locale } = await params;
  setRequestLocale(locale);

  return (
    <div className="space-y-6">
      <RescueStationRegisterForm />
    </div>
  );
}
