// Generates a bcrypt hash for ADMIN_PASSWORD_HASH without saving the password anywhere.
// Usage: cd backend && pnpm admin:hash   (type the password when asked; it is not echoed)
import bcrypt from "bcryptjs";

const MIN_LENGTH = 12;
const COST = 12;

function isStrongPassword(password) {
  if (typeof password !== "string") return false;
  if (password.length < MIN_LENGTH || password.length > 200) return false;
  return (
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9]/.test(password)
  );
}

function readHidden(prompt) {
  return new Promise((resolve) => {
    const input = process.stdin;
    process.stdout.write(prompt);
    if (!input.isTTY) {
      let data = "";
      input.setEncoding("utf8");
      input.on("data", (chunk) => {
        data += chunk;
        if (data.includes("\n")) resolve(data.split("\n")[0].replace(/\r$/, ""));
      });
      input.on("end", () => resolve(data.trim()));
      return;
    }
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");
    let value = "";
    const onData = (ch) => {
      if (ch === "\u0003") {
        process.stdout.write("\n");
        process.exit(130);
      }
      if (ch === "\r" || ch === "\n") {
        cleanup();
        process.stdout.write("\n");
        resolve(value);
        return;
      }
      if (ch === "\u007f" || ch === "\b") {
        value = value.slice(0, -1);
        return;
      }
      value += ch;
    };
    const cleanup = () => {
      input.setRawMode(false);
      input.pause();
      input.removeListener("data", onData);
    };
    input.on("data", onData);
  });
}

const password = await readHidden("Admin password (not echoed): ");
if (!isStrongPassword(password)) {
  console.error(
    "Weak password: use at least 12 characters with upper case, lower case, a digit and a symbol. Nothing was generated.",
  );
  process.exit(1);
}

const hash = await bcrypt.hash(password, COST);
console.log("\nAdd this line to your environment (Vercel → Settings → Environment Variables):");
console.log(`ADMIN_PASSWORD_HASH=${hash}`);
console.log("Do not store the password itself in the repository or in .env.example.");
