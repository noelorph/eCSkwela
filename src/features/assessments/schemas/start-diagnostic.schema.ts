import { z } from "zod";

export const startDiagnosticForm = z.object({ version_id: z.uuid() });
