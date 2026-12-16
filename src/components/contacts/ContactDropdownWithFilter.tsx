import { useState, useMemo, useRef, useEffect } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { ChevronDown, ChevronUp, Plus, Check } from 'lucide-react';
import { Separator } from '@/components/ui/separator';

interface Contact {
  id: string;
  name: string;
  type: string;
  is_active: boolean;
  rfc?: string | null;
}

interface ContactDropdownWithFilterProps {
  contacts: Contact[];
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  onAddNew?: () => void;
  addNewLabel?: string;
  disabled?: boolean;
  className?: string;
}

const LETTER_RANGES = [
  { label: 'A-C', letters: ['A', 'B', 'C'] },
  { label: 'D-F', letters: ['D', 'E', 'F'] },
  { label: 'G-I', letters: ['G', 'H', 'I'] },
  { label: 'J-L', letters: ['J', 'K', 'L'] },
  { label: 'M-O', letters: ['M', 'N', 'Ñ', 'O'] },
  { label: 'P-R', letters: ['P', 'Q', 'R'] },
  { label: 'S-U', letters: ['S', 'T', 'U'] },
  { label: 'V-Z', letters: ['V', 'W', 'X', 'Y', 'Z'] },
];

export function ContactDropdownWithFilter({
  contacts,
  value,
  onChange,
  placeholder = 'Seleccionar contacto',
  onAddNew,
  addNewLabel = '+ Registrar nuevo',
  disabled = false,
  className,
}: ContactDropdownWithFilterProps) {
  const [open, setOpen] = useState(false);
  const [selectedRange, setSelectedRange] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [canScrollUp, setCanScrollUp] = useState(false);
  const [canScrollDown, setCanScrollDown] = useState(false);

  const selectedContact = useMemo(() => 
    contacts.find(c => c.id === value),
    [contacts, value]
  );

  const filteredContacts = useMemo(() => {
    if (!selectedRange) return contacts;
    
    const range = LETTER_RANGES.find(r => r.label === selectedRange);
    if (!range) return contacts;
    
    return contacts.filter(c => {
      const firstLetter = c.name.charAt(0).toUpperCase();
      return range.letters.includes(firstLetter);
    });
  }, [contacts, selectedRange]);

  const updateScrollState = () => {
    if (scrollRef.current) {
      const { scrollTop, scrollHeight, clientHeight } = scrollRef.current;
      setCanScrollUp(scrollTop > 0);
      setCanScrollDown(scrollTop + clientHeight < scrollHeight - 1);
    }
  };

  useEffect(() => {
    if (open) {
      setTimeout(updateScrollState, 100);
    }
  }, [open, filteredContacts]);

  const startScrolling = (direction: 'up' | 'down') => {
    if (scrollIntervalRef.current) return;
    
    const scroll = () => {
      if (scrollRef.current) {
        scrollRef.current.scrollTop += direction === 'down' ? 8 : -8;
        updateScrollState();
      }
    };
    
    scroll();
    scrollIntervalRef.current = setInterval(scroll, 30);
  };

  const stopScrolling = () => {
    if (scrollIntervalRef.current) {
      clearInterval(scrollIntervalRef.current);
      scrollIntervalRef.current = null;
    }
  };

  const handleSelect = (contactId: string) => {
    onChange(contactId);
    setOpen(false);
  };

  const handleRangeClick = (rangeLabel: string) => {
    if (selectedRange === rangeLabel) {
      setSelectedRange(null);
    } else {
      setSelectedRange(rangeLabel);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn(
            "w-full justify-between font-normal",
            !value && "text-muted-foreground",
            className
          )}
          disabled={disabled}
        >
          <span className="truncate">{selectedContact?.name || placeholder}</span>
          {open ? (
            <ChevronUp className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          ) : (
            <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[520px] p-0 bg-popover border shadow-md z-50" align="start">
        {/* Letter range filter buttons */}
        <div className="p-2 border-b bg-muted/50">
          <div className="flex flex-wrap gap-1">
            <Button
              type="button"
              variant={selectedRange === null ? "default" : "outline"}
              size="sm"
              className="h-7 text-xs px-3"
              onClick={() => setSelectedRange(null)}
            >
              Todos
            </Button>
            {LETTER_RANGES.map((range) => (
              <Button
                key={range.label}
                type="button"
                variant={selectedRange === range.label ? "default" : "outline"}
                size="sm"
                className="h-7 text-xs px-3"
                onClick={() => handleRangeClick(range.label)}
              >
                {range.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Scroll up arrow */}
        <div
          className={cn(
            "flex justify-center py-1 border-b cursor-pointer transition-colors",
            canScrollUp ? "hover:bg-accent text-foreground" : "text-muted-foreground/30 cursor-default"
          )}
          onMouseEnter={() => canScrollUp && startScrolling('up')}
          onMouseLeave={stopScrolling}
        >
          <ChevronUp className="h-4 w-4" />
        </div>

        {/* Add new option */}
        {onAddNew && (
          <>
            <button
              type="button"
              className="w-full px-3 py-2 text-left text-sm font-medium text-primary hover:bg-accent flex items-center gap-2"
              onClick={() => {
                onAddNew();
                setOpen(false);
              }}
            >
              <Plus className="h-4 w-4" />
              {addNewLabel}
            </button>
            <Separator />
          </>
        )}

        {/* Contacts list */}
        <div 
          ref={scrollRef}
          className="h-[250px] overflow-y-auto"
          onScroll={updateScrollState}
        >
          {filteredContacts.length === 0 ? (
            <div className="px-3 py-6 text-center text-sm text-muted-foreground">
              No se encontraron contactos
              {selectedRange && ` en el rango ${selectedRange}`}
            </div>
          ) : (
            <div className="p-1">
              {filteredContacts.map((contact) => (
                <button
                  key={contact.id}
                  type="button"
                  className={cn(
                    "w-full px-3 py-2 text-left text-sm rounded-sm hover:bg-accent flex items-center justify-between",
                    value === contact.id && "bg-accent"
                  )}
                  onClick={() => handleSelect(contact.id)}
                >
                  <span>{contact.name}</span>
                  {value === contact.id && (
                    <Check className="h-4 w-4 text-primary" />
                  )}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Scroll down arrow */}
        <div
          className={cn(
            "flex justify-center py-1 border-t cursor-pointer transition-colors",
            canScrollDown ? "hover:bg-accent text-foreground" : "text-muted-foreground/30 cursor-default"
          )}
          onMouseEnter={() => canScrollDown && startScrolling('down')}
          onMouseLeave={stopScrolling}
        >
          <ChevronDown className="h-4 w-4" />
        </div>
      </PopoverContent>
    </Popover>
  );
}
