import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");

async function loadStudentsApi({ fetchImpl }) {
  const source = await readFile("src/features/students/api.ts", "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  const context = vm.createContext({
    FormData,
    Response,
    fetch: fetchImpl,
    process: {
      env: {
        BACKEND_URL: "http://backend.test",
      },
    },
    require,
    exports,
  });

  context.module = { exports };
  new vm.Script(outputText).runInContext(context);

  return context.module.exports;
}

test("students API client loads, creates, edits, and deactivates through the people backend", async () => {
  const requests = [];
  const { createStudent, deactivateStudent, getStudentsData, updateStudent } = await loadStudentsApi({
    fetchImpl: async (url, options = {}) => {
      requests.push({ url, options });

      return new Response(JSON.stringify({ results: [], id: 7, status: "active" }), { status: 200 });
    },
  });

  await getStudentsData("csrftoken=csrf-token; sessionid=session-key");
  await createStudent({ first_name: "Sofia" }, "cookies", "csrf-token");
  await updateStudent(7, { first_name: "Sofia Editada" }, "cookies", "csrf-token");
  await deactivateStudent(7, "cookies", "csrf-token");

  assert.deepEqual(
    requests.map((request) => request.url),
    [
      "http://backend.test/api/people/students/",
      "http://backend.test/api/people/students/",
      "http://backend.test/api/people/students/7/",
      "http://backend.test/api/people/students/7/",
    ],
  );
  assert.equal(requests[0].options.credentials, "include");
  assert.equal(requests[1].options.method, "POST");
  assert.equal(requests[2].options.method, "PATCH");
  assert.equal(requests[3].options.method, "DELETE");
  assert.equal(requests[1].options.headers["X-CSRFToken"], "csrf-token");
});

test("students management route delegates to feature UI and uses i18n product patterns", async () => {
  const [page, management, client, columns, messages] = await Promise.all([
    readFile("src/app/students/page.tsx", "utf8"),
    readFile("src/features/students/students-management-page.tsx", "utf8"),
    readFile("src/features/students/students-management-client.tsx", "utf8"),
    readFile("src/features/students/components/students-columns.tsx", "utf8"),
    readFile("src/lib/i18n/messages.ts", "utf8"),
  ]);

  assert.match(page, /AppShell/);
  assert.match(page, /activeKey="students"/);
  assert.match(page, /StudentsManagementPage/);
  assert.match(page, /const messages = allMessages\.students/);
  assert.match(messages, /students:/);
  assert.match(messages, /primaryGuardian/);
  assert.match(messages, /additionalContact/);
  assert.match(messages, /adultEmail/);
  assert.match(messages, /permissionDenied/);
  assert.match(management, /DataTable/);
  assert.match(management, /createStudentAction/);
  assert.match(management, /FilteredEmptyState/);
  assert.match(management, /TrueEmptyState/);
  assert.match(client, /zodResolver/);
  assert.match(client, /useMutation/);
  assert.match(client, /Checkbox/);
  assert.match(client, /toast\.success/);
  assert.match(client, /isMinorBirthDate/);
  assert.match(client, /additionalContactOpen/);
  assert.match(client, /addAdditionalContactAction/);
  assert.match(client, /primaryGuardian/);
  assert.match(client, /additionalContact/);
  assert.match(columns, /DropdownMenu/);
  assert.match(columns, /ShieldCheck/);
  assert.match(columns, /enableSorting: false/);
});

test("students server actions preserve privacy-sensitive contact permissions in payloads", async () => {
  const actions = await readFile("src/features/students/actions.ts", "utf8");

  assert.match(actions, /checked\(formData\.get\("include_primary_contact"\)\) \? contactFromForm\(formData, "primary"\) : null/);
  assert.match(actions, /checked\(formData\.get\("include_additional_contact"\)\) \? contactFromForm\(formData, "additional"\) : null/);
  assert.match(actions, /can_pay: prefix === "primary" \? true/);
  assert.match(actions, /receives_notifications: prefix === "primary" \? true/);
  assert.match(actions, /can_authorize_pickup: prefix === "primary" \? true/);
  assert.match(actions, /is_emergency_contact: prefix === "additional"/);
  assert.match(actions, /revalidatePath\("\/students"\)/);
});
