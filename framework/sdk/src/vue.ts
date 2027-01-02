import { getCurrentInstance, inject, onScopeDispose, shallowRef, type App } from "vue";
import type { Client } from "./client.ts";
import type { Scope } from "./scope.ts";
import type { Subscription } from "./subscriptions.ts";

export { defineAppUi, type ApprovalScreen, type AppControls, type AppUi } from "./app-ui.ts";
export { useClosingMenu } from "./closing-menu.ts";
export { ChoiceControl, ColorControl, ConfigurationEditor, DrawingArea, FilterChips, SliderControl, SwitchControl, TabsControl, TreeControl, ValueControl, type ChosenFilters, type ControlProperties, type DrawingActions, type Filter, type FilterValue, type TreeActions, type TreeEntry } from "./controls.ts";
export { FittingText, Icon, IconButton, SeveritySign, ProblemText, ProgressText, VideoPicture, type IconName } from "./components.ts";
export { boxBetween, cameraAt, curveBetween, freePlace, grid, onGrid, overlaps, seenIn, showingAll, toDrawing, zoomed, zoomStep, type Box, type Camera, type Place, type Seen } from "./drawing-geometry.ts";
export { endKey, useDrawingView, type DrawingEnd, type DrawingLine, type DrawingNode, type DrawingPort, type DrawingRegion, type DrawingView, type DrawingViewOptions, type Linking, type LineStyle } from "./drawing-view.ts";
export { chosenLook, fillTemplate, defaultUi, looksFor, provideFills, useFills, type AvailableFill, type Fill, type Look } from "./fills.ts";
export { definePluginUi, NavigationTemplate, provideCanOpenView, provideEditing, provideOpenView, provideViewPath, StatusTemplate, tellEditing, ToolTemplate, useCanOpenView, useOpenView, useViewPath, ViewTemplate, type ChangeViewPath, type OpenView, type PluginUi } from "./frame-templates.ts";
export { ownControlOf, provideValueTypes, type FindValueType, type KnownValueType } from "./known-value-types.ts";
export { offerTemplate, provideOffers, useIsOffered, type Offer } from "./offers.ts";
export { canOwnObjects, owningTab } from "./owning-tab.ts";
export { PluginPart, providePage, usePage, type Notifications, type Page, type PluginOnPage, type PluginPartName, type ShownNotification, type ThemeChoice } from "./page.ts";
export { providePluginName, provideTemplateInside, usePluginName, useTemplateUser } from "./plugin-places.ts";
export { createUndo, type Undo } from "./undo.ts";
export { useAccess, useAccessTo, type AccessToObject, type PageAccess } from "./use-access.ts";
export { defineValueRenderer, type ValueRenderer } from "./value-renderers.ts";
export { defineTemplate, isFilled, provideTemplate, TemplateSlot, type SlotData, type Template } from "./templates.ts";

/**
 * Where the page puts its connection. Each plugin on the page contains its own copy of this code, perhaps of
 * another version, and must find the connection too. The name must therefore stay the same, and so must the interface of
 * what is there: only plain data and functions.
 */
const connectionPlace = "f1:connection@1";

/** Gives the components of an app the client of the page, which they get with `useF1`, also from another copy of the SDK. */
export function provideF1(app: App<any>, client: Client): void {
  app.provide(connectionPlace, client);
}

/**
 * Gives the component a scope of its own, with the same interface as everywhere else. `data` of a
 * subscription and `connection` are reactive, and Vue closes the scope when the component is removed, so nothing has to be
 * cancelled. Call it directly in `setup`. What it returns can be used at any time after that.
 */
export function useF1(): Scope {
  if (!getCurrentInstance()) {
    throw new Error("useF1 must be called directly in setup of a component, and not later, such as after an await or in a function that handles a click");
  }
  const client = inject<Client | undefined>(connectionPlace, undefined);
  if (!client) throw new Error("useF1 found no connection. Call provideF1(app, await connect()) before the app is mounted");
  const scope = client.scope();
  onScopeDispose(scope.close);
  return withReactiveData(scope);
}

function withReactiveData(scope: Scope): Scope {
  const subscribe = scope.subscribe as (...given: unknown[]) => Subscription<unknown>;
  const connection = shallowRef(scope.connection);
  scope.onConnection((state) => (connection.value = state));
  return {
    ...scope,
    get connection() {
      return connection.value;
    },
    subscribe: ((...given: unknown[]) => reactiveSubscription(subscribe(...given))) as Scope["subscribe"],
    scope: () => withReactiveData(scope.scope()),
  };
}

function reactiveSubscription(subscription: Subscription<unknown>): Subscription<unknown> {
  // Every change gives new data instead of changing the old, so Vue does not have to look inside it.
  const data = shallowRef(subscription.data);
  subscription.onChange(() => (data.value = subscription.data));
  return {
    get data() {
      return data.value;
    },
    get ready() {
      return subscription.ready;
    },
    onChange: subscription.onChange,
    onEvent: subscription.onEvent,
    onLost: subscription.onLost,
    cancel: () => subscription.cancel(),
  };
}
