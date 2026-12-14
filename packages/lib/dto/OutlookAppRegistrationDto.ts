export type OutlookAppRegistrationDto = {
  id: string;
  displayName: string;
  clientId: string;
  tenant: string;
  hasSecret: boolean;
  connectionCount: number;
  isDefault: boolean;
};

export type OutlookAppRegistrationOptionDto = {
  id: string;
  displayName: string;
};
