export type EmployerQuestionFieldType = "textarea" | "input" | "unknown";

export type EmployerQuestion = {
  id: string;
  text: string;
  type: EmployerQuestionFieldType;
  required: boolean;
};

export type EmployerQuestionDescriptor = {
  name: string | null;
  text: string | null;
  tagName: string | null;
  required: boolean;
};
