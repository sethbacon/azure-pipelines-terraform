import * as internal from 'azure-pipelines-task-lib/internal';
import { EnvironmentVariableHelper } from '@4cloudguru/pipeline-task-ado';
import { maskableSpellings } from './secure-var-file-masking';

/**
 * The values of the job's secret variables. Read from where task-lib keeps them:
 * getVariables() would write each one to the debug log on the way.
 */
function secretVariableValues(): string[] {
    // Only a secret variable has an entry in the vault.
    return Object.values(internal._knownVariableMap)
        .map(variable => internal._vault.retrieveSecret('SECRET_' + internal._getVariableKey(variable.name)))
        .filter((value): value is string => !!value);
}

/**
 * Every secret this task can name, for text that leaves it by a way the agent does not
 * mask, such as an attachment: what the task registered itself (service connections,
 * tokens, the secure var file) and the secret pipeline variables, which is how the
 * documentation tells users to pass a sensitive Terraform variable (#1105, #1378).
 */
export function knownSecretValues(): string[] {
    const variables = secretVariableValues();
    return [...EnvironmentVariableHelper.getTrackedSecretValues(), ...variables, ...maskableSpellings(variables, [])];
}
