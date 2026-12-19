import readline from "node:readline";
import { hashPassword } from "../server/auth";

function readPassword(): Promise<string> {
  const argPassword = process.argv[2];
  if (argPassword !== undefined && argPassword.length > 0) {
    return Promise.resolve(argPassword);
  }

  return new Promise((resolve, reject) => {
    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
    });
    rl.question("Enter reviewer password to hash: ", (answer) => {
      rl.close();
      if (!answer) {
        reject(new Error("Password must not be empty"));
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
