import { render, screen } from '@testing-library/react';
import { getTermsLastUpdated, TermsContent } from '@/components/legal/TermsContent';
import TermsEmbedPage from '@/app/(public)/[lang]/(legal)/terms/embed/page';

describe('SirBro Terms of Service', () => {
  it('publishes the approved English service, marketing, and affiliate contract', () => {
    render(<TermsContent locale="en" />);

    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(20);
    expect(
      screen.getByText(
        'Acceptance of these Terms does not constitute consent to receive optional marketing or betting-partner offers.',
        { exact: false }
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText('SirBro is not a bookmaker, gambling operator, betting exchange, or payment provider.', {
        exact: false,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByText('SirBro may receive a fixed fee or commission when you follow an affiliate link', {
        exact: false,
      })
    ).toBeInTheDocument();
    expect(getTermsLastUpdated('en')).toBe('Version 2.1 · Effective 30 November 2026');
  });

  it.each([
    ['es', 'La aceptación de estos Términos no constituye consentimiento para recibir marketing opcional ni ofertas de socios de apuestas.', 'Versión 2.1 · Vigente desde el 30 de noviembre de 2026'],
    ['pt', 'A aceitação destes Termos não constitui consentimento para marketing opcional ou ofertas de parceiros de apostas.', 'Versão 2.1 · Em vigor desde 30 de novembro de 2026'],
  ] as const)('keeps the approved %s localized Terms legally aligned', (locale, consentCopy, releaseLabel) => {
    const { unmount } = render(<TermsContent locale={locale} />);

    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(20);
    expect(screen.getByText(consentCopy, { exact: false })).toBeInTheDocument();
    expect(getTermsLastUpdated(locale)).toBe(releaseLabel);

    unmount();
  });

  it.each([
    {
      locale: 'en',
      overview: '2. Overview of the Service',
      heading: 'YouTube highlights',
      nextSection: '3. Account Registration',
      paragraph: 'SirBro uses YouTube API Services to provide match highlights. By using SirBro, you agree to be bound by the YouTube Terms of Service.',
      linkLabel: 'YouTube Terms of Service',
      releaseLabel: 'Version 2.1 · Effective 30 November 2026',
    },
    {
      locale: 'es',
      overview: '2. Descripción general del Servicio',
      heading: 'Resúmenes de partidos en YouTube',
      nextSection: '3. Registro de cuenta',
      paragraph: 'SirBro utiliza los Servicios de la API de YouTube para ofrecer resúmenes de partidos. Al usar SirBro, aceptas regirte por los Términos del Servicio de YouTube.',
      linkLabel: 'Términos del Servicio de YouTube',
      releaseLabel: 'Versión 2.1 · Vigente desde el 30 de noviembre de 2026',
    },
    {
      locale: 'pt',
      overview: '2. Visão geral do Serviço',
      heading: 'Melhores momentos no YouTube',
      nextSection: '3. Registro de conta',
      paragraph: 'O SirBro usa os Serviços da API do YouTube para disponibilizar os melhores momentos das partidas. Ao usar o SirBro, você concorda em se vincular aos Termos de Serviço do YouTube.',
      linkLabel: 'Termos de Serviço do YouTube',
      releaseLabel: 'Versão 2.1 · Em vigor desde 30 de novembro de 2026',
    },
  ] as const)('publishes the YouTube clause in the $locale mobile Terms', async ({
    locale,
    overview,
    heading,
    nextSection,
    paragraph,
    linkLabel,
    releaseLabel,
  }) => {
    render(await TermsEmbedPage({ params: Promise.resolve({ lang: locale }) }));

    const subsection = screen.getByRole('heading', { name: heading, level: 3 });
    const headings = screen.getAllByRole('heading');
    const subsectionIndex = headings.indexOf(subsection);
    const link = screen.getByRole('link', { name: linkLabel });

    expect(headings[subsectionIndex - 1]).toHaveTextContent(overview);
    expect(headings[subsectionIndex + 1]).toHaveTextContent(nextSection);
    expect(subsection.nextElementSibling?.textContent).toBe(paragraph);
    expect(subsection.nextElementSibling).toContainElement(link);
    expect(link).toHaveAttribute('href', 'https://www.youtube.com/t/terms');
    expect(screen.getByText(releaseLabel)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(20);
  });
});
