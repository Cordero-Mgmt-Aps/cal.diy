import type { FormValues } from "@calcom/features/eventtypes/lib/types";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { Avatar } from "@calcom/ui/components/avatar";
import type { TeamMembers } from "@calcom/web/modules/event-types/components/EventType";
import { useFormContext } from "react-hook-form";

type CompanyEventAvailabilityTabProps = {
  teamMembers: TeamMembers;
};

export const CompanyEventAvailabilityTab = ({ teamMembers }: CompanyEventAvailabilityTabProps) => {
  const { t } = useLocale();
  const { watch } = useFormContext<FormValues>();
  const hosts = watch("hosts") ?? [];
  const membersById = new Map(teamMembers.map((member) => [member.id, member]));

  return (
    <div className="flex flex-col rounded-md border border-subtle p-6">
      <h3 className="text-emphasis mb-1 text-sm font-semibold">{t("company_event_availability_title")}</h3>
      <p className="text-subtle max-w-full text-sm leading-tight">
        {t("company_event_availability_description")}
      </p>
      {hosts.length > 0 ? (
        <ul className="mt-4 rounded-md border border-subtle">
          {hosts.map((host) => {
            const member = membersById.get(host.userId);
            const name = member?.name ?? member?.username ?? "";
            return (
              <li
                key={host.userId}
                className="flex items-center gap-3 border-subtle border-b px-3 py-2 last:border-b-0">
                <Avatar size="sm" imageSrc={member?.avatar} alt={name} />
                <span className="text-emphasis truncate text-sm font-medium">{name}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-subtle mt-4 text-sm">{t("company_event_no_hosts")}</p>
      )}
    </div>
  );
};
