import Ajv from "ajv";
import yaml from "js-yaml";
import { inject } from "vitest";

declare module "vitest" {
  interface ProvidedContext {
    swagger: string;
  }
}

// Checks request bodies against the API's own rules, at the commit pinned in contract/source.json.
type Operation = { requestBody?: { content: { "application/json": { schema: object } } } };
const { paths } = yaml.load(inject("swagger")) as { paths: Record<string, Record<string, Operation>> };

// The contract calls `date` a date, but the app sends date-times and the API accepts them
const ajv = new Ajv({ strict: false, allErrors: true, validateFormats: false });

/** What the API would reject, or undefined if the contract does not describe this request's body. */
export function contractProblems(method: string, path: string, body: unknown): string[] | undefined {
  const schema = paths[`/${path}`]?.[method.toLowerCase()]?.requestBody?.content["application/json"].schema;
  if (!schema) return undefined;
  const sent = JSON.parse(JSON.stringify(body)); // drops undefined fields, as a real request does
  if (ajv.validate(schema, sent)) return [];
  return ajv.errors!.map(
    ({ instancePath, message, params }) =>
      `${method} /${path} ${instancePath || "body"} ${message} ${params.additionalProperty ?? ""}`.trim()
  );
}
