import { handle } from "../../platform/http.ts";
import applicationService from "./seller-application.service.ts";

const getMyApplication = handle((_req, res) =>
  applicationService.loadMyApplication(res.locals.userId)
);

const submitApplication = handle(
  (req, res) =>
    applicationService.submitApplication(res.locals.userId, req.body ?? {}),
  201
);

export default { getMyApplication, submitApplication };
