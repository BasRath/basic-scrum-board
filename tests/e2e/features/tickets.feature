@regression
Feature: Manage scrum board tickets
  As a board collaborator
  I want ticket changes to persist
  So that the whole crew can follow the plan

  Scenario: Create, update, and delete a ticket
    Given the empty local scrum board is open
    When I create a ticket titled "Pack the go-bag" with description "Flashlight and snacks."
    Then "Pack the go-bag" appears in the "To Do" column
    When I reload the board
    Then "Pack the go-bag" appears in the "To Do" column
    When I change ticket "Pack the go-bag" to "Done"
    Then "Pack the go-bag" appears in the "Done" column
    When I delete ticket "Pack the go-bag"
    Then "Pack the go-bag" is absent from the board
