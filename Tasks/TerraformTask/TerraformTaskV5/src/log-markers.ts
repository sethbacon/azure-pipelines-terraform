/**
 * Keeps text a task did not write itself from acting as an agent logging command
 * when the task prints it. Byte-identical copies live in every task that prints
 * such text (scripts/check-shared-modules.js).
 *
 * The agent looks for `##vso[` anywhere in a line, not only at its start, so
 * every marker is broken. The rest of the text stays readable.
 */
export function neutralizeLoggingCommands(text: string): string {
    return text.replace(/##(?=(?:vso)?\[)/gi, '# #');
}

/** The same for a value that has to stay on one log line: line breaks become spaces. */
export function toSingleLogLine(text: string): string {
    return neutralizeLoggingCommands(text.replace(/\r\n|[\r\n\u2028\u2029]/g, ' '));
}
