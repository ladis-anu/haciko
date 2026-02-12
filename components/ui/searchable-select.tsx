'use client';

import { Check, ChevronDown } from 'lucide-react';
import * as React from 'react';

import { cn } from '@/lib/utils';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

export interface SearchableSelectItem {
  value: string;
  label: string;
}

export interface SearchableSelectProps {
  id?: string;
  items: SearchableSelectItem[];
  value?: string;
  placeholder: string;
  disabled?: boolean;
  onChange: (value?: string) => void;
  searchPlaceholder: string;
  emptyText: string;
  className?: string;
  triggerClassName?: string;
  'aria-label'?: string;
  allOptionLabel?: string;
}

export function SearchableSelect({
  id,
  items,
  value,
  placeholder,
  disabled,
  onChange,
  searchPlaceholder,
  emptyText,
  className,
  triggerClassName,
  allOptionLabel,
  ...aria
}: SearchableSelectProps) {
  const [open, setOpen] = React.useState(false);

  const selected = React.useMemo(() => items.find((i) => i.value === value), [items, value]);

  const handleSelect = (itemValue: string) => {
    if (itemValue === value) {
      onChange(undefined);
    } else {
      onChange(itemValue);
    }
    setOpen(false);
  };

  const handleClear = () => {
    onChange(undefined);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          className={cn(
            'flex h-12 w-full min-w-[9.5rem] items-center justify-between rounded-xl border border-input bg-background px-3 py-2 text-left text-sm ring-offset-background transition-colors placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 [&>span]:line-clamp-1',
            triggerClassName,
          )}
          {...aria}>
          <span className={cn(!selected && 'text-muted-foreground')}>{selected?.label ?? placeholder}</span>
          <ChevronDown className="h-4 w-4 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent className={cn('w-[--radix-popover-trigger-width] p-0', className)} align="start">
        <Command>
          <CommandInput placeholder={searchPlaceholder} />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            <CommandGroup>
              {allOptionLabel && (
                <CommandItem value="__all__" onSelect={handleClear}>
                  <Check className={cn('mr-2 h-4 w-4', !value ? 'opacity-100' : 'opacity-0')} />
                  {allOptionLabel}
                </CommandItem>
              )}
              {items.map((item) => {
                const isSelected = item.value === value;
                return (
                  <CommandItem key={item.value} value={item.label} onSelect={() => handleSelect(item.value)}>
                    <Check className={cn('mr-2 h-4 w-4', isSelected ? 'opacity-100' : 'opacity-0')} />
                    {item.label}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
