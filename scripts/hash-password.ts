import readline from "node:readline";
import { hashPassword } from "../server/auth";

function readPassword(): Promise<string> {
  if (process.argv.length >= 3) {
    const argPassword = process.argv[2];
    if (argPassword.trim().length === 0) {
      return Promise.reject(
        new Error("Error: password must not be empty or whitespace-only."),
      );
    }
    return Promise.resolve(argPassword);
  }

  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question("Enter reviewer password to hash: ", (answer) => {
      rl.close();
      if (answer.trim().length === 0) {
        reject(
          new Error("Error: password must not be empty or whitespace-only."),
        );
        return;
      }
      resolve(answer);
    });
  });
}

readPassword()
  .then((password) => {
    console.log(hashPassword(password));
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
