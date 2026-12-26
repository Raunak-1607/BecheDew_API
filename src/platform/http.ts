import type { Request, Response } from "express";

export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Sends the result as { success, data } and turns errors into messages.
export const handle =
  (
    run: (req: Request, res: Response) => Promise<unknown>,
    successStatus = 200
  ) =>
  async (req: Request, res: Response) => {
    try {
      const data = await run(req, res);
      res.status(successStatus).send({ success: true, data: data ?? null });
    } catch (err) {
      if (err instanceof HttpError) {
        res.status(err.status).send({ success: false, message: err.message });
        return;
      }
      console.error(err);
      res
        .status(500)
        .send({ success: false, message: "Something went wrong." });
    }
  };
