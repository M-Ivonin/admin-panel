import { Fragment } from 'react';
import type { Locale } from '@/lib/i18n/config';
import approvedTerms from './terms-content.v2.json';

type TermsContentProps = {
  locale?: Locale;
};

type TermsRun = {
  text: string;
  bold?: boolean;
  italic?: boolean;
  href?: string;
};

type TermsBlock =
  | { type: 'heading'; text: string }
  | { type: 'subheading'; text: string }
  | { type: 'paragraph'; runs: TermsRun[] }
  | { type: 'list'; items: TermsRun[][] };

type PublicationLocale = 'en' | 'es-419' | 'pt-BR';

const publicationLocaleBySiteLocale: Record<Locale, PublicationLocale> = {
  en: 'en',
  es: 'es-419',
  pt: 'pt-BR',
};

const releaseLabelByLocale = {
  en: { version: 'Version', effective: 'Effective', dateLocale: 'en-GB' },
  es: { version: 'Versión', effective: 'Vigente desde el', dateLocale: 'es-419' },
  pt: { version: 'Versão', effective: 'Em vigor desde', dateLocale: 'pt-BR' },
} as const;

type ApprovedTerms = {
  publication: {
    identifier: string;
    version: string;
    effectiveDate: string;
  };
  locales: Record<PublicationLocale, TermsBlock[]>;
};

const termsRelease = approvedTerms as ApprovedTerms;

export function getTermsLastUpdated(locale: Locale): string {
  const label = releaseLabelByLocale[locale];
  const { version, effectiveDate } = termsRelease.publication;
  const date = new Intl.DateTimeFormat(label.dateLocale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(effectiveDate));
  return `${label.version} ${version} · ${label.effective} ${date}`;
}

function renderRuns(runs: TermsRun[], keyPrefix: string) {
  return runs.map((run, index) => {
    let content: React.ReactNode = run.text;

    if (run.bold) {
      content = <strong>{content}</strong>;
    }
    if (run.italic) {
      content = <em>{content}</em>;
    }
    if (run.href) {
      content = <a className="underline" href={run.href}>{content}</a>;
    }

    return <Fragment key={`${keyPrefix}-${index}`}>{content}</Fragment>;
  });
}

export function TermsContent({ locale = 'en' }: TermsContentProps) {
  const blocks = termsRelease.locales[publicationLocaleBySiteLocale[locale]];

  return (
    <div className="space-y-6 text-foreground [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:mt-8 [&_h2]:mb-4 [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:mt-6 [&_h3]:mb-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:space-y-2 [&_p]:mb-4">
      {blocks.map((block, index) => {
        if (block.type === 'heading' || block.type === 'subheading') {
          const Heading = block.type === 'heading' ? 'h2' : 'h3';
          return <Heading key={`heading-${index}`}>{block.text}</Heading>;
        }

        if (block.type === 'list') {
          return (
            <ul key={`list-${index}`}>
              {block.items.map((item, itemIndex) => (
                <li key={`list-${index}-${itemIndex}`}>
                  {renderRuns(item, `list-${index}-${itemIndex}`)}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={`paragraph-${index}`}>
            {renderRuns(block.runs, `paragraph-${index}`)}
          </p>
        );
      })}
    </div>
  );
}
