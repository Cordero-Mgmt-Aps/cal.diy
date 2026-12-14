import type { PrismaClient } from "@calcom/prisma";

const OUTLOOK_APP_ID = "office365-calendar";

export type OutlookAppRegistrationWriteData = {
  displayName: string;
  clientId: string;
  tenant: string;
  encryptedClientSecret?: string | null;
};

export class OutlookAppRegistrationRepository {
  constructor(private prismaClient: PrismaClient) {}

  async findById(id: string) {
    return this.prismaClient.outlookAppRegistration.findUnique({
      where: { id },
      select: {
        id: true,
        displayName: true,
        clientId: true,
        tenant: true,
        encryptedClientSecret: true,
      },
    });
  }

  async findAll() {
    const rows = await this.prismaClient.outlookAppRegistration.findMany({
      select: {
        id: true,
        displayName: true,
        clientId: true,
        tenant: true,
        encryptedClientSecret: true,
      },
      orderBy: { displayName: "asc" },
    });
    return rows.map(({ encryptedClientSecret, ...row }) => ({
      ...row,
      hasSecret: encryptedClientSecret !== null,
    }));
  }

  async findAllOptions() {
    return this.prismaClient.outlookAppRegistration.findMany({
      select: { id: true, displayName: true },
      orderBy: { displayName: "asc" },
    });
  }

  async findByDisplayNameInsensitive(displayName: string) {
    return this.prismaClient.outlookAppRegistration.findFirst({
      where: { displayName: { equals: displayName, mode: "insensitive" } },
      select: { id: true },
    });
  }

  async create(data: OutlookAppRegistrationWriteData) {
    return this.prismaClient.outlookAppRegistration.create({ data, select: { id: true } });
  }

  async update(id: string, data: Partial<OutlookAppRegistrationWriteData>) {
    return this.prismaClient.outlookAppRegistration.update({ where: { id }, data, select: { id: true } });
  }

  async delete(id: string) {
    return this.prismaClient.outlookAppRegistration.delete({ where: { id }, select: { id: true } });
  }

  async countCredentialsGroupedByRegistrationId(): Promise<Map<string | null, number>> {
    const groups = await this.prismaClient.credential.groupBy({
      by: ["outlookAppRegistrationId"],
      where: { appId: OUTLOOK_APP_ID, delegationCredentialId: null },
      _count: { _all: true },
    });
    return new Map(groups.map((group) => [group.outlookAppRegistrationId, group._count._all]));
  }

  async findRegistrationIdByCredentialId(credentialId: number): Promise<string | null> {
    const credential = await this.prismaClient.credential.findUnique({
      where: { id: credentialId },
      select: { outlookAppRegistrationId: true },
    });
    return credential?.outlookAppRegistrationId ?? null;
  }
}
