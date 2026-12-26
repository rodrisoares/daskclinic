import type { ReactNode } from 'react';
import { LoadFailure } from '@/components/ui/load-failure';
import { LoadingLabel, Skeleton } from '@/components/ui/skeleton';
import type { MyProfessionalView } from '@/lib/professionals/professionals-api';
import { useMyProfessional } from '@/lib/professionals/use-professionals';
import { SectionCard } from './section-card';

/** Uma seção do grupo Atendimento, com os dados de quem atende. */
export function MyProfessionalSection({
  title,
  description,
  skeleton,
  children,
}: {
  title: string;
  description: string;
  /** As alturas do cinza, enquanto os dados não chegam. */
  skeleton: string[];
  children: (view: MyProfessionalView) => ReactNode;
}) {
  const query = useMyProfessional();
  return (
    <SectionCard title={title} description={description}>
      {query.data ? (
        children(query.data)
      ) : query.isError ? (
        <LoadFailure query={query} />
      ) : (
        <>
          <LoadingLabel />
          {skeleton.map((height, index) => (
            <Skeleton key={index} className={`${height} rounded-xl`} />
          ))}
        </>
      )}
    </SectionCard>
  );
}
