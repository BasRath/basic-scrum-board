import { expect } from "@playwright/test";
import { createBdd } from "playwright-bdd";

const { Given, When, Then } = createBdd();

function ticketCardName(title: string) {
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^Open ticket #\\d+: ${escaped}$`);
}

Given("the empty local scrum board is open", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "The survival plan" })).toBeVisible();
});

When(
  "I create a ticket titled {string} with description {string}",
  async ({ page }, title: string, description: string) => {
    await page.getByRole("button", { name: "Create Ticket" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill(title);
    await dialog.getByLabel("Description").fill(description);
    await dialog.getByRole("button", { name: "Create Ticket", exact: true }).click();
    await expect(dialog).toBeHidden();
  },
);

Then(
  "{string} appears in the {string} column",
  async ({ page }, title: string, status: string) => {
    const column = page.getByRole("region", { name: status, exact: true });
    await expect(column.getByRole("button", { name: ticketCardName(title) })).toBeVisible();
  },
);

When("I reload the board", async ({ page }) => {
  await page.reload();
  await expect(page.getByRole("heading", { name: "The survival plan" })).toBeVisible();
});

When(
  "I change ticket {string} to {string}",
  async ({ page }, title: string, status: string) => {
    await page.getByRole("button", { name: ticketCardName(title) }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Edit ticket" }).click();
    await dialog.getByLabel("Status").selectOption({ label: status });
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await expect(dialog).toBeHidden();
  },
);

When("I delete ticket {string}", async ({ page }, title: string) => {
  await page.getByRole("button", { name: ticketCardName(title) }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Delete ticket", exact: true }).click();
  await expect(dialog.getByRole("heading", { name: /Delete ticket #\d+\?/ })).toBeVisible();
  await dialog.getByRole("button", { name: "Delete ticket", exact: true }).click();
  await expect(dialog).toBeHidden();
});

Then("{string} is absent from the board", async ({ page }, title: string) => {
  await expect(page.getByRole("button", { name: ticketCardName(title) })).toHaveCount(0);
});
