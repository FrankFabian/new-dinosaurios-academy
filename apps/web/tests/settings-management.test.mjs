import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");

async function loadAccountsApi({ fetchImpl }) {
  const source = await readFile("src/features/settings/api.ts", "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  const context = vm.createContext({
    Response,
    URLSearchParams,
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

test("settings API client loads users and special permissions through the configured backend", async () => {
  const requests = [];
  const { getOperationalUsers, getSpecialPermissions } = await loadAccountsApi({
    fetchImpl: async (url, options = {}) => {
      requests.push({ url, options });

      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    },
  });

  await getOperationalUsers({ role: "coach", status: "active" }, "csrftoken=csrf-token; sessionid=session-key");
  await getSpecialPermissions("csrftoken=csrf-token; sessionid=session-key");

  assert.equal(requests[0].url, "http://backend.test/api/accounts/users/?status=active&role=coach");
  assert.equal(requests[0].options.credentials, "include");
  assert.equal(requests[1].url, "http://backend.test/api/accounts/special-permissions/");
});

test("settings API client supports create, edit, password, deactivate, and reactivate calls with CSRF credentials", async () => {
  const requests = [];
  const {
    changeOperationalUserPassword,
    createOperationalUser,
    deactivateOperationalUser,
    reactivateOperationalUser,
    updateOperationalUser,
  } = await loadAccountsApi({
    fetchImpl: async (url, options = {}) => {
      requests.push({ url, options });

      return new Response(JSON.stringify({ id: 7, email: "coach@example.com", status: "active" }), { status: 200 });
    },
  });

  await createOperationalUser({ email: "coach@example.com" }, "cookies", "csrf-token");
  await updateOperationalUser(7, { name: "Coach" }, "cookies", "csrf-token");
  await changeOperationalUserPassword(7, "Dinosaurios1!", "cookies", "csrf-token");
  await deactivateOperationalUser(7, "cookies", "csrf-token");
  await reactivateOperationalUser(7, "cookies", "csrf-token");

  assert.equal(requests[0].url, "http://backend.test/api/accounts/users/");
  assert.equal(requests[0].options.method, "POST");
  assert.equal(requests[1].url, "http://backend.test/api/accounts/users/7/");
  assert.equal(requests[1].options.method, "PATCH");
  assert.equal(requests[2].url, "http://backend.test/api/accounts/users/7/change-password/");
  assert.equal(requests[2].options.method, "POST");
  assert.equal(requests[3].options.method, "DELETE");
  assert.equal(JSON.parse(requests[4].options.body).status, "active");
  assert.equal(requests[0].options.headers["X-CSRFToken"], "csrf-token");
});

test("settings route delegates Usuarios y roles to feature UI with admin-only access", async () => {
  const [page, management, messages] = await Promise.all([
    readFile("src/app/settings/page.tsx", "utf8"),
    readFile("src/features/settings/users-management-page.tsx", "utf8"),
    readFile("src/lib/i18n/messages.ts", "utf8"),
  ]);

  assert.match(page, /AppShell/);
  assert.match(page, /activeKey="settings"/);
  assert.match(page, /UsersManagementPage/);
  assert.match(page, /SettingsManagementClient/);
  assert.match(page, /authState\.user\.roles\.includes\("admin"\)/);
  assert.match(page, /messages\.permissionDenied/);
  assert.match(management, /Usuarios operativos/);
  assert.match(messages, /settings:/);
  assert.match(messages, /trueEmpty/);
  assert.match(messages, /filteredEmpty/);
  assert.match(messages, /passwordPolicy/);
});

test("settings management uses URL filters, feature columns, table, forms, toasts, and no duplicated primary actions", async () => {
  const [management, client, columns, dataTable, actions] = await Promise.all([
    readFile("src/features/settings/users-management-page.tsx", "utf8"),
    readFile("src/features/settings/settings-management-client.tsx", "utf8"),
    readFile("src/features/settings/components/users-columns.tsx", "utf8"),
    readFile("src/components/organisms/data-table.tsx", "utf8"),
    readFile("src/features/settings/actions.ts", "utf8"),
  ]);

  assert.match(management, /StatusFilterLinks/);
  assert.match(management, /RoleFilterLinks/);
  assert.match(management, /"use client"/);
  assert.match(management, /href=\{`\/settings\?status=\$\{status\}&role=\$\{selectedRole\}`\}/);
  assert.match(management, /href=\{`\/settings\?status=\$\{selectedStatus\}&role=\$\{role\}`\}/);
  assert.match(management, /FilteredEmptyState/);
  assert.match(management, /TrueEmptyState/);
  assert.match(management, /DataTable/);
  assert.match(columns, /createUsersColumns/);
  assert.match(columns, /DropdownMenu/);
  assert.match(columns, /messages\.passwordAction/);
  assert.match(dataTable, /useReactTable/);
  assert.match(dataTable, /TableHeader/);
  assert.match(client, /useMutation/);
  assert.match(client, /zodResolver/);
  assert.match(client, /react-hook-form/);
  assert.match(client, /toast\.success/);
  assert.match(client, /form\.formState\.isDirty/);
  assert.match(client, /passwordConfirmation/);
  assert.match(client, /Dinosaurios1!/);
  assert.match(actions, /revalidatePath\("\/settings"\)/);
  assert.doesNotMatch(management, /<table/);
});
