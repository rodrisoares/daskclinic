export interface ServiceUsage {
  futureAppointments: number;
  soldPackages: number;
}

/** Zero enquanto não houver agenda nem pacotes: é aqui que a conta entra. */
export const usageOf = (_serviceId: string): ServiceUsage => ({
  ...{ futureAppointments: 0, soldPackages: 0 },
});
