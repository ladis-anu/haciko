'use client';

import { useSearchParams } from 'next/navigation';

import { AnimalReportForm } from '@/components/animal-report-form';

export default function ReportPage() {
  const searchParams = useSearchParams();
  const type = searchParams.get('type');
  const resolvedType = type === 'found' ? 'found' : 'lost';

  return <AnimalReportForm mode="create" initialEventType={resolvedType} />;
}
