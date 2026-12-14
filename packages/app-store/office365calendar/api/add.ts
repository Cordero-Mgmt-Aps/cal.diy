import type { NextApiRequest, NextApiResponse } from "next";
import { stringify } from "node:querystring";

import { WEBAPP_URL_FOR_OAUTH } from "@calcom/lib/constants";
import { ErrorWithCode } from "@calcom/lib/errors";

import { getOutlookAuthorityUrl } from "../lib/outlookAppRegistration";
import { prepareOutlookAuthorize } from "../lib/outlookConnect";

const scopes = ["User.Read", "Calendars.Read", "Calendars.ReadWrite", "offline_access"];

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === "GET") {
    let prepared: Awaited<ReturnType<typeof prepareOutlookAuthorize>>;
    try {
      prepared = await prepareOutlookAuthorize(req, res);
    } catch (error) {
      if (error instanceof ErrorWithCode) return res.status(400).json({ message: error.message });
      throw error;
    }
    if (prepared.type === "choose") return res.status(200).json({ url: prepared.url });
    const params = {
      response_type: "code",
      scope: scopes.join(" "),
      client_id: prepared.keys.clientId,
      prompt: "select_account",
      redirect_uri: `${WEBAPP_URL_FOR_OAUTH}/api/integrations/office365calendar/callback`,
      state: prepared.state,
    };
    const query = stringify(params);
    const url = `${getOutlookAuthorityUrl(prepared.keys.tenant, "authorize")}?${query}`;
    res.status(200).json({ url });
  }
}
