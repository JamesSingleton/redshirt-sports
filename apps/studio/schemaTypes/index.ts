import { definitions } from "./definitions";
import { documents } from "./documents";

// Creating a new constant 'schemaTypes' which is a copy of the 'documents' array
export const schemaTypes = [...documents, ...definitions];

// Exporting the 'schemaTypes' constant as the default export of this module
