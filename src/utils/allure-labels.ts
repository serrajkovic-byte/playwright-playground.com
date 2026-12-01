import * as allure from 'allure-js-commons';
import { Severity } from 'allure-js-commons';

type AllureLabels = {
  epic: string;
  feature: string;
  severity: Severity;
};

export async function setAllureLabels({ epic, feature, severity }: AllureLabels): Promise<void> {
  await allure.epic(epic);
  await allure.feature(feature);
  await allure.severity(severity);
}
