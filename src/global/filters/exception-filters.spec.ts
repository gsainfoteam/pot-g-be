import { BadRequestException, Logger } from "@nestjs/common";
import { BaseWsExceptionFilter, WsException } from "@nestjs/websockets";
import { mock } from "../../../test/support/mock";
import { AllExceptionsFilter } from "./all-exception.filter";
import { WsExceptionFilter } from "./ws-exception.filter";

describe("exception filters", () => {
  function setup() {
    const slack = mock<any>();
    slack.sendText.mockRejectedValue(new Error("down"));
    const response = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ method: "GET", url: "/x" }),
        getResponse: () => response,
      }),
    } as never;
    return {
      filter: new AllExceptionsFilter(slack),
      slack,
      response,
      host,
    };
  }

  beforeEach(() => {
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it.each([
    ["with", false],
    ["without", true],
  ])("passes an HTTP error %s a stack through without alerting", (_, strip) => {
    const { filter, slack, response, host } = setup();
    const error = new BadRequestException("bad");
    if (strip) error.stack = undefined;
    filter.catch(error, host);
    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith({
      statusCode: 400,
      message: "bad",
    });
    expect(slack.sendText).not.toHaveBeenCalled();
  });

  it.each([new Error("secret detail"), "secret string"])(
    "hides %s from the client and alerts Slack",
    (exception) => {
      const { filter, slack, response, host } = setup();
      filter.catch(exception, host);
      expect(response.json).toHaveBeenCalledWith({
        statusCode: 500,
        message: "An unexpected error occurred.",
      });
      expect(slack.sendText).toHaveBeenCalledWith(
        expect.stringContaining("secret"),
        { channel: "bug" },
      );
    },
  );

  it("leaves WebSocket errors to the WS filter", () => {
    const { filter, response, host } = setup();
    filter.catch(new WsException("ws"), host);
    expect(response.status).not.toHaveBeenCalled();

    const base = jest
      .spyOn(BaseWsExceptionFilter.prototype, "catch")
      .mockImplementation(() => undefined);
    const wsHost = { switchToWs: () => ({ getData: () => ({}) }) } as never;
    new WsExceptionFilter().catch(new WsException("ws"), wsHost);
    expect(base).toHaveBeenCalled();
  });
});
