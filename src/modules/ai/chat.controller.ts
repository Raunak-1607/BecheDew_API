import { handle, HttpError } from "../../platform/http.ts";
import { answerChatMessage, type ChatTurn } from "./chat.service.ts";

const MAX_MESSAGE_LENGTH = 500;
const MAX_HISTORY = 6;

const readHistory = (value: unknown): ChatTurn[] =>
  (Array.isArray(value) ? value : [])
    .filter(
      (turn) =>
        (turn?.role === "user" || turn?.role === "assistant") &&
        typeof turn.content === "string"
    )
    .slice(-MAX_HISTORY)
    .map((turn) => ({
      role: turn.role,
      content: turn.content.slice(0, 1000),
    }));

const postGeneral = handle(async (req, res) => {
  const message =
    typeof req.body?.message === "string" ? req.body.message.trim() : "";
  if (!message) throw new HttpError(400, "Write a message first.");
  if (message.length > MAX_MESSAGE_LENGTH) {
    throw new HttpError(
      400,
      `Keep your message under ${MAX_MESSAGE_LENGTH} characters.`
    );
  }
  // Identity always comes from the verified token, never the body.
  return answerChatMessage(
    message,
    readHistory(req.body.history),
    res.locals.userId
  );
});

export default { postGeneral };
