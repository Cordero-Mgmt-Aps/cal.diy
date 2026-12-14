import type { OutlookAppRegistrationRepository } from "@calcom/app-store/office365calendar/lib/OutlookAppRegistrationRepository";
import {
  encryptOutlookClientSecret,
  getInheritedDefaultKeys,
  OUTLOOK_DEFAULT_REGISTRATION_ID,
} from "@calcom/app-store/office365calendar/lib/outlookAppRegistration";
import type {
  OutlookAppRegistrationDto,
  OutlookAppRegistrationOptionDto,
} from "@calcom/lib/dto/OutlookAppRegistrationDto";
import { ErrorWithCode } from "@calcom/lib/errors";
import type {
  CreateOutlookAppRegistrationInput,
  UpdateOutlookAppRegistrationInput,
} from "../lib/outlookAppRegistrationSchemas";

export interface IOutlookAppRegistrationServiceDeps {
  outlookAppRegistrationRepository: OutlookAppRegistrationRepository;
}

const isDefaultRegistration = (id: string) => id === OUTLOOK_DEFAULT_REGISTRATION_ID;

export class OutlookAppRegistrationService {
  constructor(private deps: IOutlookAppRegistrationServiceDeps) {}

  async listForAdmin(): Promise<OutlookAppRegistrationDto[]> {
    const repository = this.deps.outlookAppRegistrationRepository;
    const [rows, counts, inherited] = await Promise.all([
      repository.findAll(),
      repository.countCredentialsGroupedByRegistrationId(),
      getInheritedDefaultKeys(),
    ]);

    const dtos = rows.map((row): OutlookAppRegistrationDto => {
      const isDefault = isDefaultRegistration(row.id);
      const inheriting = isDefault && !row.hasSecret && inherited !== null;
      return {
        id: row.id,
        displayName: row.displayName,
        clientId: inheriting ? inherited.clientId : row.clientId,
        tenant: row.tenant,
        hasSecret: row.hasSecret || inheriting,
        connectionCount: this.countFor(row.id, counts),
        isDefault,
      };
    });

    return dtos.sort((a, b) => {
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
      return a.displayName.localeCompare(b.displayName, undefined, { sensitivity: "base" });
    });
  }

  async listOptions(): Promise<OutlookAppRegistrationOptionDto[]> {
    return this.deps.outlookAppRegistrationRepository.findAllOptions();
  }

  async create(input: CreateOutlookAppRegistrationInput): Promise<OutlookAppRegistrationDto> {
    const repository = this.deps.outlookAppRegistrationRepository;
    const duplicate = await repository.findByDisplayNameInsensitive(input.displayName);
    if (duplicate) throw ErrorWithCode.Factory.BadRequest("outlook_registration_name_taken");

    const created = await repository.create({
      displayName: input.displayName,
      clientId: input.clientId,
      tenant: input.tenant,
      encryptedClientSecret: encryptOutlookClientSecret(input.clientSecret),
    });

    return {
      id: created.id,
      displayName: input.displayName,
      clientId: input.clientId,
      tenant: input.tenant,
      hasSecret: true,
      connectionCount: 0,
      isDefault: false,
    };
  }

  async update(input: UpdateOutlookAppRegistrationInput): Promise<{ id: string }> {
    const repository = this.deps.outlookAppRegistrationRepository;
    const existing = await repository.findById(input.id);
    if (!existing) throw ErrorWithCode.Factory.NotFound("outlook_registration_not_found");

    if (input.displayName.toLowerCase() !== existing.displayName.toLowerCase()) {
      const duplicate = await repository.findByDisplayNameInsensitive(input.displayName);
      if (duplicate && duplicate.id !== existing.id) {
        throw ErrorWithCode.Factory.BadRequest("outlook_registration_name_taken");
      }
    }

    const data: { displayName: string; encryptedClientSecret?: string; clientId?: string } = {
      displayName: input.displayName,
    };

    if (input.clientSecret) {
      data.encryptedClientSecret = encryptOutlookClientSecret(input.clientSecret);

      // The stored client id of an inheriting default is only a snapshot; pairing the new secret
      // with the client id currently in the app keys keeps the stored pair consistent.
      if (isDefaultRegistration(existing.id) && existing.encryptedClientSecret === null) {
        const inherited = await getInheritedDefaultKeys();
        if (inherited) data.clientId = inherited.clientId;
      }
    }

    return repository.update(existing.id, data);
  }

  async delete(id: string): Promise<{ id: string }> {
    const repository = this.deps.outlookAppRegistrationRepository;
    const existing = await repository.findById(id);
    if (!existing) throw ErrorWithCode.Factory.NotFound("outlook_registration_not_found");

    const counts = await repository.countCredentialsGroupedByRegistrationId();
    const connectionCount = this.countFor(existing.id, counts);
    if (connectionCount > 0) {
      throw ErrorWithCode.Factory.BadRequest("outlook_registration_in_use", { connectionCount });
    }

    return repository.delete(existing.id);
  }

  private countFor(id: string, counts: Map<string | null, number>): number {
    const own = counts.get(id) ?? 0;
    return isDefaultRegistration(id) ? own + (counts.get(null) ?? 0) : own;
  }
}
