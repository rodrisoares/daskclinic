import type { RouteObject } from 'react-router';
import {
  RoutePageCrash,
  RouteScreenCrash,
} from '@/components/errors/route-crash';
import { InternalArea } from '@/components/layout/internal-area';
import { CLINIC_ROOT, PLATFORM_ROOT } from '@/lib/navigation/profile-menus';
import { SessionGate } from '@/components/entry/session-gate';
import type { LegalKind } from '@/lib/legal/legal-api';
import { LEGAL_DOCUMENTS } from '@/lib/legal/legal-documents';
import { ENTRY, SITE_PATH } from '@/lib/navigation/entry-paths';
import { AcceptLegalPage } from '@/pages/entry/accept-legal-page';
import { ChangePasswordPage } from '@/pages/entry/change-password-page';
import { ChooseClinicPage } from '@/pages/entry/choose-clinic-page';
import { CodePage } from '@/pages/entry/code-page';
import { ClinicBlockedPage } from '@/pages/entry/clinic-blocked-page';
import { ConfirmEmailPage } from '@/pages/entry/confirm-email-page';
import { ConfirmNewEmailPage } from '@/pages/entry/confirm-new-email-page';
import { ForgotPasswordPage } from '@/pages/entry/forgot-password-page';
import { HomeRedirect } from '@/pages/entry/home-redirect';
import { InvitePage } from '@/pages/entry/invite-page';
import { LoginPage } from '@/pages/entry/login-page';
import { NotMePage } from '@/pages/entry/not-me-page';
import { ResetPasswordPage } from '@/pages/entry/reset-password-page';
import { SetupTwoFactorPage } from '@/pages/entry/setup-two-factor-page';
import { SignupPage } from '@/pages/entry/signup-page';
import { HomePage } from '@/pages/home/home-page';
import { LegalDocumentPage } from '@/pages/legal/legal-document-page';
import { NotificationsPage } from '@/pages/notifications/notifications-page';
import { IncompletePatientsPage } from '@/pages/patients/incomplete-page';
import { OnboardingPage } from '@/pages/onboarding/onboarding-page';
import { PatientPage } from '@/pages/patients/patient-page';
import { PatientsPage } from '@/pages/patients/patients-page';
import { ProfessionalPage } from '@/pages/professionals/professional-page';
import { ProfessionalsPage } from '@/pages/professionals/professionals-page';
import { ProfilePage } from '@/pages/profile/profile-page';
import { OwnershipPage } from '@/pages/ownership/ownership-page';
import { ClinicPage } from '@/pages/platform/clinic-page';
import { ClinicsPage } from '@/pages/platform/clinics-page';
import { DocumentsPage } from '@/pages/platform/documents-page';
import { NewClinicPage } from '@/pages/platform/new-clinic-page';
import { PricesPage } from '@/pages/platform/prices-page';
import { SupportEntryPage } from '@/pages/platform/support-entry-page';
import { PlanPage } from '@/pages/plan/plan-page';
import { PlaceholderPage } from '@/pages/placeholder-page';
import { ClinicProfilePage } from '@/pages/settings/clinic-profile-page';
import { HoursPage } from '@/pages/settings/hours-page';
import { NewServicePage, ServicePage } from '@/pages/services/service-page';
import { ServicesPage } from '@/pages/services/services-page';
import { ParametersPage } from '@/pages/settings/parameters-page';
import { SiteRoute } from '@/pages/site/site-route';
import { TeamPage } from '@/pages/team/team-page';

/**
 * Uma tela nova entra na lista da área dela (`screens`). A tela que
 * quebra dá lugar ao aviso de erro, e a moldura continua.
 */
function internalRoutes(
  root: string,
  platform: boolean,
  screens: RouteObject[],
): RouteObject {
  return {
    path: root,
    element: <InternalArea platform={platform} />,
    children: [
      {
        errorElement: <RouteScreenCrash />,
        children: [
          { index: true, element: <HomeRedirect /> },
          ...screens,
          { path: '*', element: <PlaceholderPage /> },
        ],
      },
    ],
  };
}

/** Cada seção tem o seu endereço, e o F5 volta a ela. */
const PROFILE_ROUTE = 'meu-perfil/:section?';

const routes: RouteObject[] = [
  // O site abre para todos, conectados ou não, e não espera a API.
  { path: SITE_PATH, element: <SiteRoute /> },
  ...Object.entries(LEGAL_DOCUMENTS).map(([kind, { path }]) => ({
    path,
    element: <LegalDocumentPage kind={kind as LegalKind} />,
  })),
  // Quem esqueceu a senha não espera a API dizer se há alguém no sistema.
  { path: ENTRY.forgotPassword, element: <ForgotPasswordPage /> },
  { path: ENTRY.resetPassword, element: <ResetPasswordPage /> },
  { path: ENTRY.confirmNewEmail, element: <ConfirmNewEmailPage /> },
  { path: ENTRY.notMe, element: <NotMePage /> },
  { path: ENTRY.invite, element: <InvitePage /> },
  {
    element: <SessionGate />,
    children: [
      { path: ENTRY.login, element: <LoginPage /> },
      { path: ENTRY.signup, element: <SignupPage /> },
      { path: ENTRY.confirmEmail, element: <ConfirmEmailPage /> },
      { path: ENTRY.code, element: <CodePage /> },
      { path: ENTRY.changePassword, element: <ChangePasswordPage /> },
      { path: ENTRY.setupTwoFactor, element: <SetupTwoFactorPage /> },
      { path: ENTRY.chooseClinic, element: <ChooseClinicPage /> },
      { path: ENTRY.acceptLegal, element: <AcceptLegalPage /> },
      { path: ENTRY.clinicBlocked, element: <ClinicBlockedPage /> },
      { path: ENTRY.onboarding, element: <OnboardingPage /> },
      internalRoutes(CLINIC_ROOT, false, [
        { path: 'inicio', element: <HomePage /> },
        { path: 'avisos', element: <NotificationsPage /> },
        { path: PROFILE_ROUTE, element: <ProfilePage /> },
        { path: 'pacientes', element: <PatientsPage /> },
        {
          path: 'pacientes/incompletos',
          element: <IncompletePatientsPage />,
        },
        { path: 'pacientes/:patientId', element: <PatientPage /> },
        { path: 'configuracoes/clinica', element: <ClinicProfilePage /> },
        { path: 'configuracoes/horarios', element: <HoursPage /> },
        { path: 'configuracoes/servicos', element: <ServicesPage /> },
        { path: 'configuracoes/servicos/novo', element: <NewServicePage /> },
        {
          path: 'configuracoes/servicos/:serviceId',
          element: <ServicePage />,
        },
        {
          path: 'configuracoes/profissionais',
          element: <ProfessionalsPage />,
        },
        {
          path: 'configuracoes/profissionais/:professionalId',
          element: <ProfessionalPage />,
        },
        { path: 'configuracoes/parametros', element: <ParametersPage /> },
        { path: 'administracao/usuarios', element: <TeamPage /> },
        { path: 'administracao/plano', element: <PlanPage /> },
        { path: 'administracao/titularidade', element: <OwnershipPage /> },
      ]),
      internalRoutes(PLATFORM_ROOT, true, [
        { path: 'clinicas', element: <ClinicsPage /> },
        { path: 'clinicas/nova', element: <NewClinicPage /> },
        { path: 'clinicas/:clinicId', element: <ClinicPage /> },
        { path: 'clinicas/:clinicId/suporte', element: <SupportEntryPage /> },
        { path: 'planos', element: <PricesPage /> },
        { path: 'documentos', element: <DocumentsPage /> },
        { path: 'meus-avisos', element: <NotificationsPage /> },
        { path: PROFILE_ROUTE, element: <ProfilePage /> },
      ]),
      { path: '*', element: <HomeRedirect /> },
    ],
  },
];

/** Todas as rotas, com as de desenvolvimento na frente. */
export function appRoutes(devRoutes: RouteObject[] = []): RouteObject[] {
  return [
    { errorElement: <RoutePageCrash />, children: [...devRoutes, ...routes] },
  ];
}
