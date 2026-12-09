import { Select as Base } from "@base-ui/react/select"
import { useState, type FC } from "react"

import type { SelectOption, SelectProps as Props } from "./Select"

/**
 * Milo's dropdown: the closed field looks like the other fields, and the open
 * list is Milo's too (the browser's native list can't be styled). Base UI
 * handles keyboard, type-ahead, screen readers and positioning.
 *
 * Inside a sheet (a native <dialog>) the list renders into that dialog, so it
 * sits above the sheet and stays clickable.
 */
const BaseSelect: FC<Props> = ({ id, value, onChange, options, groups, placeholder, disabled, ...rest }) => {
  const sections = groups ?? [{ options: options ?? [] }]
  const items = sections.flatMap((section) => section.options)
  const [container, setContainer] = useState<HTMLElement | null>(null)

  return (
    <Base.Root
      value={value}
      items={items}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null && next !== undefined) onChange(String(next))
      }}
    >
      <Base.Trigger
        id={id}
        aria-label={rest["aria-label"]}
        ref={(element: HTMLElement | null) => setContainer(element?.closest("dialog") ?? null)}
        className="field select-trigger w-full rounded-xl px-3 py-2"
      >
        <Base.Value className="select-value" placeholder={placeholder} />
        <Base.Icon className="select-icon">
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
            <path d="M3 4.5l3 3 3-3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Base.Icon>
      </Base.Trigger>
      <Base.Portal container={container}>
        <Base.Positioner className="select-positioner" sideOffset={6} alignItemWithTrigger={false}>
          <Base.Popup className="select-popup">
            {sections.map((section, index) =>
              section.label ? (
                <Base.Group key={section.label} className="select-group">
                  <Base.GroupLabel className="select-group-label">{section.label}</Base.GroupLabel>
                  {section.options.map((option) => (
                    <Item key={option.value} option={option} />
                  ))}
                </Base.Group>
              ) : (
                section.options.map((option) => <Item key={`${index}-${option.value}`} option={option} />)
              ),
            )}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  )
}

const Item: FC<{ option: SelectOption }> = ({ option }) => (
  <Base.Item value={option.value} className="select-item">
    <Base.ItemText className="select-item-text">{option.label}</Base.ItemText>
    <Base.ItemIndicator className="select-check">
      <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
        <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Base.ItemIndicator>
  </Base.Item>
)

export default BaseSelect
